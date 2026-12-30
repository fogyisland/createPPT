const fs = require('fs');
const path = require('path');
const PptxGenJS = require('pptxgenjs');
const { resolveTheme } = require('./themes');
const { renderCover, renderToc, renderContentSlide, renderClosing } = require('./slide-layouts');
const { getImageDimensions, getDataUriDimensions } = require('./image-meta');
const { buildTocEntries, buildFallbackNotes, isClosingTitle, isTocPage } = require('./slide-content');
const { getDeckLabels } = require('./deck-labels');
const { auditOutline } = require('./slide-qa');
const { applyTransitionsToPptxBuffer, normalizeTransition, applyVectorImagesToPptxBuffer } = require('./pptx-ooxml');
const { preloadMermaidDiagrams } = require('./mermaid-adapter');
const { preloadInfographics, getCachedInfographicSvg } = require('./infographic-adapter');
const { preloadVegaCharts, getCachedVegaSvg } = require('./vega-adapter');
const { renderCustomSvg } = require('./visual-renderer');
const { resolveDiagram } = require('./diagram-engine');
const { normalizeItems } = require('./slide-content');

const IMAGE_TIMEOUT_MS = 15000;
const MIME_BY_EXT = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp'
};

async function fetchImageBuffer(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), IMAGE_TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const contentType = (response.headers.get('content-type') || '').split(';')[0].trim();
    if (!contentType.startsWith('image/')) {
      throw new Error(`unexpected content-type: ${contentType || 'unknown'}`);
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length === 0) throw new Error('empty image response');
    return { buffer, contentType };
  } finally {
    clearTimeout(timer);
  }
}

async function readLocalImage(filePath) {
  const buffer = await fs.promises.readFile(filePath);
  if (buffer.length === 0) throw new Error('empty image file');
  const contentType = MIME_BY_EXT[path.extname(filePath).toLowerCase()] || 'image/png';
  return { buffer, contentType };
}

function toDataUri({ buffer, contentType }) {
  return `data:${contentType};base64,${buffer.toString('base64')}`;
}

function withDimensions(dataUri, buffer) {
  const dims = buffer ? getImageDimensions(buffer) : getDataUriDimensions(dataUri);
  return { dataUri, width: dims ? dims.width : 0, height: dims ? dims.height : 0 };
}

async function loadSlideImage(source) {
  if (source.startsWith('data:image/')) return withDimensions(source, null);
  if (/^https?:\/\//i.test(source)) {
    const payload = await fetchImageBuffer(source);
    return withDimensions(toDataUri(payload), payload.buffer);
  }
  const payload = await readLocalImage(source);
  return withDimensions(toDataUri(payload), payload.buffer);
}

async function loadCoverImage(images, warnings) {
  const source = images && images[0] ? images[0] : null;
  if (!source) return null;
  try {
    return await loadSlideImage(source);
  } catch (err) {
    warnings.push(`封面图片加载失败: ${err.message || err}`);
    return null;
  }
}

function firstItem(content) {
  if (!Array.isArray(content) || content.length === 0) return '';
  const first = content[0];
  return typeof first === 'string' ? first : (first && first.text) || '';
}

// Prefer the presenter notes written by the outline generator; otherwise derive
// a readable script from the slide title and content so every slide has notes.
function attachNotes(slide, page, kind, labels) {
  const explicit = page && typeof page.notes === 'string' ? page.notes.trim() : '';
  const text = explicit || buildFallbackNotes(page, kind, labels);
  if (text) slide.addNotes(text);
  return slide;
}

function buildCoverMeta(topic, deckTitle) {
  const year = String(new Date().getFullYear());
  const context = topic && topic !== deckTitle ? topic : '';
  return context ? `${context} · ${year}` : year;
}

// Images are fetched over the network, so they are loaded concurrently instead
// of one after another: a 20 page deck used to pay 20 sequential round trips
// (up to 15s each). The concurrency is capped so a large deck cannot open an
// unbounded number of sockets at once.
const IMAGE_LOAD_CONCURRENCY = 6;

async function loadImagesByPage(outline, images, startIndex, warnings) {
  const targets = [];
  for (let i = startIndex; i < outline.length; i++) {
    const source = images && images[i] ? images[i] : null;
    if (source) targets.push({ index: i, source });
  }
  const loaded = new Map();
  let cursor = 0;
  const worker = async () => {
    while (cursor < targets.length) {
      const { index, source } = targets[cursor];
      cursor += 1;
      try {
        loaded.set(index, await loadSlideImage(source));
      } catch (err) {
        warnings.push(`第 ${index + 1} 页图片加载失败: ${err.message || err}`);
      }
    }
  };
  const workerCount = Math.min(IMAGE_LOAD_CONCURRENCY, targets.length);
  const workers = [];
  for (let i = 0; i < workerCount; i += 1) workers.push(worker());
  await Promise.all(workers);
  return loaded;
}

// The raster and the vector of the same picture are paired per page, so the
// OOXML pass can find the media file by its content.
function buildVectorImageMap(images, imageSvgs) {
  const map = {};
  for (const [index, svg] of Object.entries(imageSvgs || {})) {
    const raster = images && images[index];
    if (!raster || !svg) continue;
    map[raster] = svg;
  }
  return map;
}

async function buildPPT({
  content, themeId, customPrimary, customTheme, themeMode = 'light', images, imageSvgs, topic, language, diagramStyle = 'clean', morph = true, density, transition, saveDialog, sendProgress
}) {
  const warnings = [];
  const outline = Array.isArray(content && content.outline) ? content.outline : [];
  const total = outline.length;
  if (total === 0) {
    throw new Error('大纲为空，无法生成 PPT');
  }
  const firstTitle = total > 0 && outline[0] ? String(outline[0].title || '') : '';
  const labels = getDeckLabels(language, [topic, content && content.title, firstTitle].filter(Boolean).join(' '));
  const theme = {
    ...resolveTheme(themeId, customPrimary || (customTheme && customTheme.primary), customTheme, themeMode),
    labels
  };
  warnings.push(...auditOutline(outline, { density }));
  await preloadMermaidDiagrams(content);
  await preloadInfographics(content, theme, diagramStyle);
  await preloadVegaCharts(content, theme);

  const diagramImages = new Map();
  // Every infographic page needs a Chromium round trip to rasterise, so the
  // pages are rasterised concurrently instead of one after another.
  const infographicJobs = [];
  for (let i = 0; i < outline.length; i += 1) {
    const page = outline[i];
    const spec = resolveDiagram(page, normalizeItems(page && page.content));
    if (spec && spec.kind === 'vega') {
      const svg = getCachedVegaSvg(spec.spec, theme);
      if (svg) {
        infographicJobs.push((async () => {
          let dataUrl = '';
          if (process.versions && process.versions.electron) {
            try {
              const raster = await renderCustomSvg({ svg, backgroundColor: theme.bg, width: 1290, height: 495 });
              dataUrl = raster.dataUrl;
            } catch (err) {
              warnings.push(`第 ${i + 1} 页 Vega 图表栅格化失败，已改用矢量图：${err.message || err}`);
              dataUrl = '';
            }
          }
          diagramImages.set(i, dataUrl || `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`);
        })());
      }
      continue;
    }
    if (spec && spec.kind === 'infographic') {
      const svg = getCachedInfographicSvg(spec.syntax, theme, diagramStyle);
      if (svg) {
        infographicJobs.push((async () => {
          let dataUrl = '';
          if (process.versions && process.versions.electron) {
            try {
              const raster = await renderCustomSvg({ svg, backgroundColor: theme.bg, width: 1290, height: 495 });
              dataUrl = raster.dataUrl;
            } catch (err) {
              // Falling back to the vector SVG keeps the slide usable; the
              // reason travels back to the user with the other warnings.
              warnings.push(`第 ${i + 1} 页信息图栅格化失败，已改用矢量图：${err.message || err}`);
              dataUrl = '';
            }
          }
          diagramImages.set(i, dataUrl || `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`);
        })());
      }
    }
  }
  await Promise.all(infographicJobs);

  sendProgress(5, '正在创建 PPT...');

  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9';
  const deckTitle = (content && content.title) || labels.defaultDeckTitle;
  pptx.title = deckTitle;
  pptx.author = 'Booming AI PPT 生成器';
  pptx.subject = topic || deckTitle;

  // Use an explicit closing/Thanks page at the end of the outline when present;
  // otherwise append a default closing slide outside the outline.
  const hasExplicitClosing = total > 1 && outline[total - 1] && isClosingTitle(outline[total - 1].title);
  const contentEnd = hasExplicitClosing ? total - 1 : total;
  const slideTotal = hasExplicitClosing ? total : total + 1;
  const coverImage = await loadCoverImage(images, warnings);
  const coverSubtitle = firstItem(outline[0].content) || outline[0].summary || topic || '';
  const coverSlide = renderCover(pptx, theme, {
    title: deckTitle,
    subtitle: coverSubtitle,
    meta: buildCoverMeta(topic, deckTitle),
    image: coverImage
  });
  attachNotes(coverSlide, {
    ...outline[0], title: deckTitle, content: coverSubtitle ? [coverSubtitle] : []
  }, 'cover', labels);

  const hasToc = total > 1 && isTocPage(outline[1]);
  if (hasToc) {
    const tocItems = buildTocEntries(outline);
    const tocSlide = renderToc(pptx, theme, { items: tocItems, pageNum: 2, total: slideTotal });
    attachNotes(tocSlide, {
      ...(outline[1] || {}), title: labels.tocTitle, content: tocItems.map((item) => item.title)
    }, 'toc', labels);
    sendProgress(15, '目录页已添加');
  }

  const startIndex = hasToc ? 2 : 1;
  const contentTotal = Math.max(contentEnd - startIndex, 0);
  const loadedImages = await loadImagesByPage(outline, images, startIndex, warnings);

  for (let i = startIndex; i < contentEnd; i++) {
    const done = i - startIndex + 1;
    sendProgress(15 + Math.round((done / Math.max(contentTotal, 1)) * 72), `正在设计第 ${i + 1} / ${contentEnd} 页...`);
    const image = loadedImages.get(i) || null;
    const slide = renderContentSlide(pptx, theme, outline[i], {
      pageNum: i + 1,
      total: slideTotal,
      deckTitle,
      eyebrow: deckTitle,
      footerText: topic || deckTitle,
      imageData: image ? image.dataUri : null,
      imageWidth: image ? image.width : 0,
      imageHeight: image ? image.height : 0,
      diagramStyle: diagramStyle === 'sketch' ? 'sketch' : 'clean',
      diagramImage: diagramImages.get(i) || null
    });
    attachNotes(slide, outline[i], 'content', labels);
  }

  sendProgress(90, '添加结尾页...');
  const closingPage = hasExplicitClosing ? outline[total - 1] : null;
  const closingSlide = renderClosing(pptx, theme, {
    title: (closingPage && closingPage.title) || labels.closingTitle,
    subtitle: (closingPage && (closingPage.summary || firstItem(closingPage.content))) || labels.closingSubtitle,
    pageNum: slideTotal,
    total: slideTotal,
    footerText: topic || deckTitle
  });
  attachNotes(closingSlide, closingPage || {}, 'closing', labels);

  sendProgress(95, '正在保存文件...');
  const filePath = await saveDialog(`${deckTitle}.pptx`);
  if (!filePath) {
    return { success: false, canceled: true, error: '用户取消保存' };
  }
  const rawBuffer = await pptx.write({ outputType: 'nodebuffer' });
  // The slide transition is written into the OOXML after PptxGenJS is done.
  const transitionKind = normalizeTransition(transition === undefined ? 'morph' : transition);
  let finalBuffer = await applyTransitionsToPptxBuffer(rawBuffer, {
    kind: morph === false ? 'none' : transitionKind,
    speed: 'med',
    option: 'byObject'
  });
  // The local illustrations are vector artwork; the raster stays as the
  // fallback and the SVG is embedded next to it.
  if (imageSvgs && Object.keys(imageSvgs).length) {
    finalBuffer = await applyVectorImagesToPptxBuffer(finalBuffer, buildVectorImageMap(images, imageSvgs));
  }
  await fs.promises.writeFile(filePath, finalBuffer);
  sendProgress(100, 'PPT 生成完成');
  return { success: true, output: filePath, warnings };
}

module.exports = { buildPPT };
