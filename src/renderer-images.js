/* The illustrations: the content key, the stale check, the local and the
cloud engine and the per-page image helpers. */

function clearGeneratedImages() {
  Object.keys(generatedImages).forEach((key) => delete generatedImages[key]);
  Object.keys(generatedImageMeta).forEach((key) => delete generatedImageMeta[key]);
  Object.keys(draftImageNames).forEach((key) => delete draftImageNames[key]);
}

async function generateContent() {
  const topic = topicInput.value.trim();
  const pages = parseInt(pageRange.value);
  const apiKey = apiKeyInput.value.trim();

  if (!topic) { showError('请输入 PPT 主题'); return; }
  if (!apiKey) { showError('请输入 API Key'); return; }

  hideError();
  setLoading(true, generateBtn);
  updateProgress(10, '正在生成内容...');

  try {
    const result = await window.electronAPI.generateContent({
      topic,
      pages,
      direction: directionSelect?.value || 'auto',
      language: currentLanguage(),
      reference: referenceDoc ? { fileName: referenceDoc.fileName, text: referenceDoc.text } : null,
      apiKey,
      apiEndpoint: apiEndpointInput.value.trim(),
      modelName: modelNameInput.value.trim()
    });
    if (result.success && result.content) {
      currentContent = result.content;
      clearGeneratedImages();
      pendingDraft = null;
      removeDraftBanner();
      updateProgress(100, '内容生成完成!');
      renderEditablePages();
      scheduleDraftSave(0);
      statusText.textContent = '内容已生成，可编辑后继续';
      requestThemeRecommendation({ silent: true }).catch((err) => logWarn('Theme recommendation error:', err));
    } else {
      showError(result.error || '内容生成失败');
    }
  } catch (err) {
    showError(err.message || '生成失败');
  } finally {
    setLoading(false, generateBtn);
  }
}

function imageContentKey(index, pageData) {
  const themeId = currentThemeId || styleSelect.value;
  const title = String((pageData && pageData.title) || '').trim();
  const summary = String((pageData && pageData.summary) || '').trim();
  const content = Array.isArray(pageData && pageData.content) ? pageData.content : [];
  return [themeId, customThemePrimary || '', title, summary, content.join('\n')].join('|');
}

function isImageStale(index) {
  const meta = generatedImageMeta[index];
  if (!generatedImages[index] || !meta || !meta.key) return false;
  const pageData = currentContent && currentContent.outline ? currentContent.outline[index] : null;
  return meta.key !== imageContentKey(index, pageData);
}

function neighborMotif(index) {
  const outline = currentContent && currentContent.outline ? currentContent.outline : [];
  for (let i = index - 1; i >= 0; i -= 1) {
    if (generatedImageMeta[i] && generatedImageMeta[i].motif) return generatedImageMeta[i].motif;
  }
  for (let i = index + 1; i < outline.length; i += 1) {
    if (generatedImageMeta[i] && generatedImageMeta[i].motif) return generatedImageMeta[i].motif;
  }
  return '';
}

// Style used by a neighbouring page, so a freshly drawn illustration never
// repeats the look of the slide right next to it.
function neighborStyle(index) {
  const outline = currentContent && currentContent.outline ? currentContent.outline : [];
  for (let i = index - 1; i >= 0; i -= 1) {
    if (generatedImageMeta[i] && generatedImageMeta[i].style) return generatedImageMeta[i].style;
  }
  for (let i = index + 1; i < outline.length; i += 1) {
    if (generatedImageMeta[i] && generatedImageMeta[i].style) return generatedImageMeta[i].style;
  }
  return '';
}

function renderGeneratedImage(index, imageUrl, pageData) {
  const imgEl = document.getElementById(`img-page-${index}`);
  if (!imgEl) return;
  const img = document.createElement('img');
  img.src = imageUrl;
  img.className = 'page-image';
  const title = String((pageData && pageData.title) || '').trim();
  img.alt = title ? `${title} 配图` : '配图';
  imgEl.replaceChildren(img);
  imgEl.classList.remove('placeholder');
}

function collectImageSupport(model, outlineLength) {
  const support = {};
  for (let i = 0; i < outlineLength; i += 1) support[i] = false;
  const slides = (model && model.slides) || [];
  slides.forEach((slide) => {
    if (!Number.isInteger(slide.outlineIndex)) return;
    if (slide.kind === 'cover') support[slide.outlineIndex] = true;
    else if (slide.kind === 'content') support[slide.outlineIndex] = Boolean(slide.imageSupported);
  });
  return support;
}

// Mirrors main/slide-content.js isTocPage() through the shared TocRules
// module: only a page whose title really is a table of contents is the TOC.
// The built-in PPT Skill explicitly does not force a TOC page, so index 1 is
// often a normal content page — treating it as the TOC would silently drop
// its illustration.
function isTocOutlineIndex(index) {
  const outline = currentContent && currentContent.outline ? currentContent.outline : [];
  if (!Number.isInteger(index) || index < 0 || index >= outline.length) return false;
  const rules = window.TocRules;
  if (rules && typeof rules.isTocPage === 'function') {
    return rules.isTocPage(outline[index], index, outline.length);
  }
  const title = String((outline[index] && outline[index].title) || '').trim();
  return /^(?:目录|议程|contents|agenda|table\s+of\s+contents)$/i.test(title);
}

async function loadImageSupportMap() {
  const outline = currentContent && currentContent.outline ? currentContent.outline : [];
  const result = await window.electronAPI.getPreviewModel({
    ...previewContext(),
    content: currentContent,
    imageIndexes: Object.keys(generatedImages).map(Number)
  });
  if (!result?.success || !result.model) return null;
  return collectImageSupport(result.model, outline.length);
}

function imagePlaceholderText(index, supported) {
  if (isTocOutlineIndex(index)) return '目录页自动排版，无需配图';
  if (!supported) return '本页为数据图表或章节版式，自动保留原排版，无需配图';
  return '点击「生成配图」或本页「重绘配图」绘制该页插画';
}

// References to the per-page elements the image UI updates. They are looked
// up once per editor rebuild: the "redraw" button used to be found with an
// attribute selector, which scans the whole editor subtree for every page on
// every preview refresh.
const pageUiRefs = {};

function cachePageUiRefs() {
  Object.keys(pageUiRefs).forEach((key) => delete pageUiRefs[key]);
  const outline = currentContent && currentContent.outline ? currentContent.outline : [];
  const buttons = previewArea.querySelectorAll('[data-regen-image]');
  const byIndex = new Map();
  for (const btn of buttons) byIndex.set(Number(btn.dataset.regenImage), btn);
  for (let i = 0; i < outline.length; i += 1) {
    pageUiRefs[i] = {
      regenBtn: byIndex.get(i) || null,
      staleTag: document.getElementById(`image-stale-${i}`),
      container: document.getElementById(`img-page-${i}`)
    };
  }
}

function updatePageImageUi(index) {
  if (!currentContent || !currentContent.outline || !currentContent.outline[index]) return;
  const supported = previewImageSupport[index] !== false;
  const hasImage = Boolean(generatedImages[index]);
  const refs = pageUiRefs[index];
  const regenBtn = refs ? refs.regenBtn : previewArea.querySelector(`[data-regen-image="${index}"]`);
  const staleTag = refs ? refs.staleTag : document.getElementById(`image-stale-${index}`);
  if (regenBtn) {
    regenBtn.disabled = !supported;
    regenBtn.title = supported ? '只重新生成这一页的配图' : '数据图表与章节页自动保留原版式，无需配图';
  }
  if (staleTag) {
    const stale = hasImage && isImageStale(index);
    staleTag.classList.toggle('d-none', !stale);
    staleTag.textContent = stale ? '内容/配色已变，建议重绘' : '';
  }
  const container = refs ? refs.container : document.getElementById(`img-page-${index}`);
  if (container && !hasImage) {
    const placeholder = container.querySelector('.placeholder-text');
    if (placeholder) placeholder.textContent = imagePlaceholderText(index, supported);
  }
}

function updateAllPageImageUi() {
  const outline = currentContent && currentContent.outline ? currentContent.outline : [];
  for (let i = 0; i < outline.length; i += 1) updatePageImageUi(i);
}

async function resolveImageSettings() {
  const saved = await window.electronAPI.getSettings();
  const mode = currentImageConfigMode === 'independent' ? 'independent' : 'shared';
  const provider = currentImageProvider === 'cloud' ? 'cloud' : 'local';
  const mainEndpoint = apiEndpointInput.value.trim() || saved.apiEndpoint || '';
  const mainKey = apiKeyInput.value.trim() || saved.apiKey || '';

  if (mode === 'shared') {
    return {
      provider,
      mode,
      imageApiEndpoint: mainEndpoint,
      imageModel: (imageModelInput?.value || '').trim(),
      apiKey: mainKey
    };
  }
  return {
    provider,
    mode,
    imageApiEndpoint: (imageApiEndpointInput?.value || '').trim() || saved.imageApiEndpoint || '',
    imageModel: (imageModelInput?.value || '').trim(),
    apiKey: (imageApiKeyInput?.value || '').trim() || mainKey
  };
}

function validateImageSettings(settings) {
  if (settings.mode === 'shared') {
    if (!settings.imageApiEndpoint) return '请先在「模型服务」中填写 API Endpoint';
    if (!settings.apiKey) return '请先在「模型服务」中填写 API Key';
    if (!settings.imageModel) return '请填写图像模型（需为支持生图的模型，如 gpt-image-1 / image-01）';
    return '';
  }
  if (!settings.imageApiEndpoint) return '请填写生图 API Endpoint';
  if (!settings.apiKey) return '请填写生图 API Key，或先填写模型服务 API Key';
  if (!settings.imageModel) return '请填写图像模型';
  return '';
}

// The deck picks one coherent rendering family; the pages then alternate
// between its primary and accent style so neighbouring slides differ while
// the deck still reads as one visual system.
let deckStyleFamily = { primary: '', secondary: '' };

async function resolveDeckStyleFamily() {
  const selected = localVisualStyleSelect?.value || 'auto';
  if (selected !== 'auto') {
    deckStyleFamily = { primary: selected, secondary: selected };
    return deckStyleFamily;
  }
  try {
    const result = await window.electronAPI.resolveDeckStyles({
      style: selected,
      topic: topicInput.value.trim(),
      direction: directionSelect?.value || 'auto',
      themeId: currentThemeId || styleSelect.value,
      customPrimary: themes.custom?.primary || customThemePrimary,
      themeMode: currentThemeMode(),
      seed: `${currentThemeId || styleSelect.value}|${currentContent?.title || ''}`
    });
    if (result?.success && result.primary) {
      deckStyleFamily = { primary: result.primary, secondary: result.secondary || result.primary };
      return deckStyleFamily;
    }
  } catch (err) {
    logWarn('解析整套配图风格失败，回退自动分配:', err.message || err);
  }
  deckStyleFamily = { primary: 'auto', secondary: 'auto' };
  return deckStyleFamily;
}

function styleForPage(index) {
  const family = deckStyleFamily || {};
  if (!family.primary) return localVisualStyleSelect?.value || 'auto';
  if (family.primary === family.secondary) return family.primary;
  return index % 2 === 0 ? family.primary : family.secondary;
}

// The cover slide shows the deck title (content.title), while the outline's
// first page may carry a different headline. Illustrations must quote exactly
// the text the slide displays, otherwise the cover art contradicts the cover.
function illustrationPage(pageData, index) {
  const page = pageData && typeof pageData === 'object' ? pageData : {};
  if (index !== 0 || !currentContent) return page;
  const deckTitle = String(currentContent.title || '').trim();
  if (!deckTitle || deckTitle === String(page.title || '').trim()) return page;
  return { ...page, title: deckTitle };
}

// Cover / table-of-contents pages get an atmospheric treatment, content pages
// get a subject — the same page-role split professional deck generators use.
function illustrationRole(index) {
  if (index === 0) return 'cover';
  if (isTocOutlineIndex(index)) return 'toc';
  return 'content';
}

async function generateLocalImageForPage(pageData, index, progress, previousMotif, variant = 0, previousStyle = '') {
  updateProgress(
    Math.round(((progress.position - 1) / progress.total) * 100),
    `本地绘制第 ${index + 1} 页配图（${progress.position}/${progress.total}）...`
  );
  const sourcePage = pageData;
  const artPage = illustrationPage(pageData, index);
  try {
    const result = await window.electronAPI.renderVisual({
      page: artPage,
      index,
      previousMotif,
      previousStyle,
      variant,
      role: illustrationRole(index),
      style: styleForPage(index),
      topic: topicInput.value.trim(),
      direction: directionSelect?.value || 'auto',
      themeId: currentThemeId || styleSelect.value,
      customPrimary: themes.custom?.primary || customThemePrimary
    });
    if (result?.success && result.dataUrl) {
      generatedImages[index] = result.dataUrl;
      // The local engine draws vector artwork; the PPTX embeds the SVG next
      // to the raster so it stays sharp on any projector.
      if (result.svgDataUrl) {
        generatedImageSvgs[index] = result.svgDataUrl;
      } else {
        delete generatedImageSvgs[index];
      }
      generatedImageMeta[index] = {
        motif: result.motif || '',
        style: result.style || '',
        provider: 'local',
        variant,
        key: imageContentKey(index, sourcePage)
      };
      renderGeneratedImage(index, result.dataUrl, sourcePage);
      return { failure: '', motif: result.motif || '', style: result.style || '' };
    }
    return { failure: `第 ${index + 1} 页：${result?.error || '未返回图片'}`, motif: '', style: '' };
  } catch (err) {
    return { failure: `第 ${index + 1} 页：${err.message || err}`, motif: '', style: '' };
  }
}

async function generateCloudImageForPage(pageData, index, progress, settings, theme, requestId) {
  const sourcePage = pageData;
  // The cloud prompt must quote the same title the slide shows.
  const prompt = window.ImagePrompt.buildCloudImagePrompt(illustrationPage(pageData, index), theme);
  updateProgress(
    Math.round(((progress.position - 1) / progress.total) * 100),
    `云端生成第 ${index + 1} 页图片（${progress.position}/${progress.total}）...`
  );
  try {
    const result = await window.electronAPI.generateImage({
      prompt,
      mode: settings.mode,
      imageEndpoint: settings.imageApiEndpoint,
      imageKey: settings.apiKey,
      imageModel: settings.imageModel,
      requestId: requestId || ''
    });
    if (result?.success && result.imageUrl) {
      generatedImages[index] = result.imageUrl;
      generatedImageMeta[index] = {
        motif: String(pageData.visual || ''),
        provider: 'cloud',
        key: imageContentKey(index, sourcePage)
      };
      renderGeneratedImage(index, result.imageUrl, sourcePage);
      return { failure: '', fatal: false, canceled: false };
    }
    return {
      failure: `第 ${index + 1} 页：${result?.error || '未返回图片'}`,
      fatal: Boolean(result?.fatal),
      canceled: Boolean(result?.canceled)
    };
  } catch (err) {
    return { failure: `第 ${index + 1} 页：${err.message || err}`, fatal: false, canceled: false };
  }
}

function reportImageFailures(failures, hasFatalFailure, totalPages) {
  const summary = hasFatalFailure
    ? '云端生图配置有误，已停止（详见提示）'
    : `配图生成失败 ${failures.length}/${totalPages} 页`;
  updateProgress(100, summary);
  showError(hasFatalFailure ? `配图失败：${failures[0]}` : `配图生成失败：${failures[0]}`);
  statusText.textContent = summary;
  logWarn('Image generation failures:', failures);
}

function isCloudImageReady(settings) {
  if (settings.provider !== 'cloud') return true;
  const invalidReason = validateImageSettings(settings);
  if (invalidReason) {
    showError(invalidReason);
    return false;
  }
  return true;
}

let activeImageJob = null;
