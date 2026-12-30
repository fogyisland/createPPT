// Builds a serialisable, read-only description of every slide the PPTX builder
// would produce. The renderer process paints these descriptors as a live 16:9
// preview, so the preview can never drift from the layout selection or the
// chart / metric / step parsing that the real export uses.
const { resolveTheme } = require('./themes');
const { getDeckLabels } = require('./deck-labels');
const {
  buildTocEntries,
  normalizeItems,
  parseMetric,
  parseChartSeries,
  detectChartKind,
  parseTable,
  parseSteps,
  parseCompare,
  splitPointPrefix,
  parseTimeline,
  parseLayerStack,
  parseBento,
  parseFunnel,
  sectionNumberFromTitle,
  isSectionTitle,
  isClosingTitle,
  isTocPage
} = require('./slide-content');
const { selectContentLayout, supportsImageLayout } = require('./slide-layouts');
const { pickCoverVariant } = require('./slide-kit');
const { resolveDiagram, buildDiagramShapes } = require('./diagram-engine');
const { diagramToSvg } = require('./diagram-render');
const { getCachedInfographicSvg } = require('./infographic-adapter');
const { getCachedVegaSvg } = require('./vega-adapter');

function firstItemText(content) {
  if (!Array.isArray(content) || content.length === 0) return '';
  const first = content[0];
  return typeof first === 'string' ? first : (first && first.text) || '';
}

function coverMeta(topic, deckTitle) {
  const year = String(new Date().getFullYear());
  return topic && topic !== deckTitle ? `${topic} · ${year}` : year;
}

// Why a diagram could not be drawn, in words the user can act on.
function diagramErrorFor(spec) {
  if (!spec) return '';
  if (spec.kind === 'mermaid') {
    return 'Mermaid 代码无法解析：需要形如 "flowchart LR" 的图声明，且箭头只支持 -->、-.->、==>（不支持 -->>）';
  }
  if (spec.kind === 'infographic') {
    return '信息图 DSL 无法解析：该模板的 data 块格式不正确';
  }
  if (spec.kind === 'vega') {
    return 'Vega-Lite 图表无法编译：spec 不合法';
  }
  return '该图示无法绘制，已退回普通版式';
}

function contentDescriptor(page, index, items, hasImage, sectionOrdinal, labels, theme, diagramStyle) {
  const safePage = { ...page, title: String((page && page.title) || '') };
  const summary = String((page && page.summary) || '').trim();
  // The page's diagram is resolved once and reused by the layout picker, the
  // image-compatibility check and the diagram renderer.
  const spec = resolveDiagram(safePage, items);
  const layout = selectContentLayout(safePage, items, hasImage, spec);
  const descriptor = {
    kind: 'content',
    outlineIndex: index,
    pageNum: index + 1,
    layout,
    title: safePage.title,
    summary,
    hasImage: Boolean(hasImage),
    imageSupported: supportsImageLayout(safePage, items, spec)
  };
  if (layout === 'section') {
    return {
      ...descriptor,
      sectionNumber: sectionNumberFromTitle(safePage.title) || sectionOrdinal,
      subtitle: summary || items[0] || '',
      items: summary ? items.slice(0, 2) : []
    };
  }
  if (layout === 'diagram') {
    if (spec && spec.kind === 'infographic') {
      return {
        ...descriptor,
        imageSupported: false,
        diagramKind: 'infographic',
        diagramVariant: 'infographic',
        diagramStyle,
        diagramSvg: getCachedInfographicSvg(spec.syntax, theme, diagramStyle)
      };
    }
    if (spec && spec.kind === 'vega') {
      return {
        ...descriptor,
        imageSupported: false,
        diagramKind: 'vega',
        diagramVariant: 'vega',
        diagramStyle,
        diagramSvg: getCachedVegaSvg(spec.spec, theme)
      };
    }
    const result = spec ? buildDiagramShapes({ spec, theme, pageNum: index + 1, title: safePage.title, hasSummary: Boolean(summary) }) : null;
    return {
      ...descriptor,
      imageSupported: false,
      diagramKind: result ? result.kind : '',
      diagramVariant: result ? result.variant : '',
      diagramStyle: diagramStyle,
      diagramSvg: result ? diagramToSvg(result, theme, { style: diagramStyle }) : '',
      // The diagram was asked for but could not be drawn: the editor shows the
      // reason instead of an empty page.
      diagramError: result ? '' : diagramErrorFor(spec)
    };
  }
  if (layout === 'chart' || layout === 'line' || layout === 'pie') {
    return {
      ...descriptor,
      // The chart type is resolved once in the main process, so the preview
      // never has to repeat the title heuristics.
      chartKind: detectChartKind(safePage.title),
      series: parseChartSeries(items)
    };
  }
  if (layout === 'stats') return { ...descriptor, metrics: items.map(parseMetric) };
  if (layout === 'table') return { ...descriptor, table: parseTable(items) };
  if (layout === 'steps') return { ...descriptor, steps: parseSteps(items) };
  if (layout === 'compare') return { ...descriptor, panels: parseCompare(safePage, items, labels) };
  if (layout === 'funnel') return { ...descriptor, series: parseFunnel(safePage, items) };
  if (layout === 'timeline_horizontal') return { ...descriptor, points: parseTimeline(items) };
  if (layout === 'layer_stack') return { ...descriptor, layers: parseLayerStack(safePage, items) };
  if (layout === 'bento_asymmetric') return { ...descriptor, cards: parseBento(items) };
  if (layout === 'image') {
    return {
      ...descriptor,
      imageVariant: summary ? 'split' : 'bleed',
      items,
      points: items.map(splitPointPrefix)
    };
  }
  return { ...descriptor, items, points: items.map(splitPointPrefix) };
}

function buildPreviewModel({
  content, themeId, customPrimary, customTheme, themeMode = 'light', topic, imageIndexes = [], language, diagramStyle = 'clean'
} = {}) {
  const outline = Array.isArray(content && content.outline) ? content.outline : [];
  const deckTitle = String((content && content.title) || '');
  const firstTitle = outline[0] && typeof outline[0] === 'object' ? String(outline[0].title || '') : '';
  const labels = getDeckLabels(language, [topic, deckTitle, firstTitle].filter(Boolean).join(' '));
  const theme = {
    ...resolveTheme(themeId, customPrimary || (customTheme && customTheme.primary), customTheme, themeMode),
    labels
  };
  if (outline.length === 0) {
    return { theme, labels, deckTitle: '', total: 0, slides: [] };
  }

  const imageSet = new Set(
    (Array.isArray(imageIndexes) ? imageIndexes : []).map((value) => Number(value)).filter(Number.isFinite)
  );
  const safeTitle = deckTitle || labels.defaultDeckTitle;
  const lastPage = outline[outline.length - 1];
  const hasExplicitClosing = outline.length > 1 && lastPage && isClosingTitle(lastPage.title);
  const contentEnd = hasExplicitClosing ? outline.length - 1 : outline.length;
  const slideTotal = hasExplicitClosing ? outline.length : outline.length + 1;
  const firstPage = outline[0] && typeof outline[0] === 'object' ? outline[0] : {};
  const topicText = String(topic || '').trim();
  const coverHasImage = imageSet.has(0);
  const slides = [{
    kind: 'cover',
    outlineIndex: 0,
    pageNum: 1,
    title: safeTitle,
    subtitle: firstItemText(firstPage.content) || String(firstPage.summary || '').trim() || topicText,
    meta: coverMeta(topicText, safeTitle),
    variant: coverHasImage ? 'split' : pickCoverVariant(safeTitle),
    hasImage: coverHasImage,
    imageSupported: true
  }];

  const hasToc = outline.length > 1 && isTocPage(outline[1]);
  if (hasToc) {
    slides.push({ kind: 'toc', outlineIndex: 1, pageNum: 2, items: buildTocEntries(outline), imageSupported: false });
  }

  const startIndex = hasToc ? 2 : 1;
  let sectionOrdinal = 0;
  for (let i = startIndex; i < contentEnd; i++) {
    const rawPage = outline[i] && typeof outline[i] === 'object' ? outline[i] : {};
    const items = normalizeItems(rawPage.content);
    const isSection = items.length <= 1 && isSectionTitle(rawPage.title);
    if (isSection) sectionOrdinal += 1;
    slides.push(contentDescriptor(rawPage, i, items, imageSet.has(i), sectionOrdinal, labels, theme, diagramStyle === 'sketch' ? 'sketch' : 'clean'));
  }

  slides.push({
    kind: 'closing',
    ...(hasExplicitClosing ? { outlineIndex: outline.length - 1 } : {}),
    pageNum: slideTotal,
    title: (hasExplicitClosing && lastPage.title) || labels.closingTitle,
    subtitle: (hasExplicitClosing && (String(lastPage.summary || '').trim() || firstItemText(lastPage.content))) || labels.closingSubtitle,
    imageSupported: false
  });

  slides.forEach((slide) => {
    slide.deckTitle = safeTitle;
    slide.total = slideTotal;
  });
  return { theme, labels, deckTitle: safeTitle, total: slideTotal, slides };
}

module.exports = { buildPreviewModel };
