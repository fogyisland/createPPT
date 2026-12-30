// Slide design system: one grid, one type scale, one token set. Layout variants
// are picked from each page's content shape so decks get rhythm without setup.
const {
  SLIDE_W, SLIDE_H, MARGIN_X, CONTENT_W, FONT, FONT_NUM, FONT_QUOTE, CARD_SHADOW,
  pad2, pickCoverVariant, addRect, addEllipse, addFooter, addHeader, drawSummaryBox, newSlide, addCoverImage,
  fitFontSize, estimateTextHeight, imageFrameWidth
} = require('./slide-kit');
const {
  normalizeItems, parseMetric, parseChartSeries, detectChartKind, parseTable, parseSteps, parseCompare,
  splitPointPrefix, parseTimeline, parseLayerStack, parseBento, parseFunnel,
  sectionNumberFromTitle, isSectionTitle
} = require('./slide-content');
const { themeLabels, formatLabel } = require('./deck-labels');
const {
  renderChart, renderLineChart, renderPieChart, renderTable, renderSteps, renderCompare
} = require('./slide-layouts-extra');
const {
  renderTimeline, renderLayerStack, renderBento, renderFunnel
} = require('./slide-layouts-semantic');
const { resolveDiagram, buildDiagramShapes, diagramArea } = require('./diagram-engine');
const { drawDiagramPptx } = require('./diagram-render');

// `diagramSpec` may be passed in when the caller already resolved the page's
// diagram. resolveDiagram() scans the title and summary with a dozen regexes,
// so resolving it once per page instead of up to five times keeps a preview
// rebuild proportional to the deck instead of to the deck squared.
function selectContentLayout(page, items, hasImage, diagramSpec) {
  const spec = diagramSpec === undefined ? resolveDiagram(page, items) : diagramSpec;
  // Chapter dividers always keep their dedicated transition layout; structured
  // data pages (metrics / charts / tables / steps / compare / semantic shapes)
  // keep their data layout even when an illustration exists, so an image never
  // hides data.
  if (items.length <= 1 && isSectionTitle(page.title || '')) return 'section';
  if (items.length >= 2 && items.length <= 4 && !parseTimeline(items) && items.map(parseMetric).every(Boolean)) return 'stats';
  if (parseChartSeries(items)) {
    if (parseFunnel(page, items)) return 'funnel';
    const kind = detectChartKind(page.title);
    // The ring is a pie variant and the filled area is a line variant: they
    // share the layout, only the chart type differs.
    if (kind === 'pie' || kind === 'doughnut') return 'pie';
    if (kind === 'line' || kind === 'area') return 'line';
    return 'chart';
  }
  if (parseTable(items)) return 'table';
  if (page && page.diagram && spec) return 'diagram';
  if (parseSteps(items)) return 'steps';
  if (parseTimeline(items)) return 'timeline_horizontal';
  if (parseLayerStack(page, items)) return 'layer_stack';
  if (parseBento(items)) return 'bento_asymmetric';
  if (parseCompare(page, items)) return 'compare';
  if (hasImage) return 'image';
  if (spec) return 'diagram';
  if (items.length === 1 && items[0].length >= 12) return 'statement';
  if (items.length >= 2 && items.length <= 3 && items.every((t) => t.length >= 4 && t.length <= 34)) return 'cards';
  return 'bullets';
}

// Whether a generated illustration would actually be rendered on this page.
// Data / chapter pages keep their dedicated layout, so batch generation skips
// them instead of spending cloud tokens on unused art.
const IMAGE_COMPATIBLE_LAYOUTS = new Set(['statement', 'cards', 'bullets']);

// `diagramSpec` is the page's already-resolved diagram, if the caller has one.
function supportsImageLayout(page, items, diagramSpec) {
  const safePage = page && typeof page === 'object' ? page : {};
  const list = Array.isArray(items) ? items : normalizeItems(safePage.content);
  return IMAGE_COMPATIBLE_LAYOUTS.has(selectContentLayout(safePage, list, false, diagramSpec));
}

function cardLine(theme, width = 0.75) {
  return { color: theme.line, width };
}

// Adds a text box that renders an optional "label：detail" point with the
// label in bold and the explanation in regular weight (micro-typography).
function addPointText(slide, theme, text, options, { boldAll = false } = {}) {
  const base = { fontFace: (theme && theme.font) || FONT, color: theme.ink, ...options };
  const parts = splitPointPrefix(text);
  if (!parts.hasPrefix) {
    slide.addText(text, { ...base, bold: boldAll });
    return;
  }
  slide.addText([
    { text: `${parts.prefix}${parts.separator}`, options: { bold: true, color: theme.ink } },
    { text: parts.detail, options: { bold: boldAll, color: theme.ink } }
  ], base);
}

// ============= Cover =============

function coverTitleSize(headline) {
  if (headline.length > 24) return 24;
  if (headline.length > 18) return 26;
  if (headline.length > 13) return 29;
  if (headline.length > 10) return 32;
  if (headline.length > 8) return 36;
  return 42;
}

function drawCoverArt(slide, pptx, theme) {
  addEllipse(slide, pptx, { x: 6.6, y: 0.55, w: 2.3, h: 2.3, color: theme.secondary, objectName: '!!bg-orb-1' });
  addEllipse(slide, pptx, { x: 7.15, y: 2.9, w: 3.4, h: 3.4, color: theme.secondary, transparency: 42, objectName: '!!bg-orb-2' });
  addEllipse(slide, pptx, { x: 6.55, y: 3.3, w: 1.32, h: 1.32, color: theme.accentOnPrimary });
  addEllipse(slide, pptx, { x: 6.81, y: 3.56, w: 0.8, h: 0.8, color: theme.primary });
}

function renderCover(pptx, theme, { title, subtitle, meta, image }) {
  const headline = title || themeLabels(theme).defaultDeckTitle;
  if (image && image.dataUri) return renderCoverSplit(pptx, theme, { title, subtitle, meta, image });
  const variant = pickCoverVariant(headline);
  if (variant === 'bleed') return renderCoverBleed(pptx, theme, { title, subtitle, meta });
  if (variant === 'band') return renderCoverBand(pptx, theme, { title, subtitle, meta });
  return renderCoverSplit(pptx, theme, { title, subtitle, meta, image });
}

function coverSubtitle(headline, subtitle) {
  return subtitle && subtitle.trim() !== String(headline).trim() ? subtitle : '';
}

function renderCoverSplit(pptx, theme, { title, subtitle, meta, image }) {
  const slide = newSlide(pptx, theme);
  const panelW = imageFrameWidth(SLIDE_H);
  const panelX = SLIDE_W - panelW;
  addRect(slide, pptx, { x: panelX, y: 0, w: panelW, h: SLIDE_H, color: theme.primary });
  if (image && image.dataUri) {
    addCoverImage(slide, pptx, {
      data: image.dataUri, x: panelX, y: 0, w: panelW, h: SLIDE_H,
      width: image.width, height: image.height, altText: title || themeLabels(theme).coverAlt,
      objectName: '!!hero-image'
    });
    addRect(slide, pptx, { x: panelX, y: 0, w: panelW, h: SLIDE_H, color: theme.primary, transparency: 52 });
    addRect(slide, pptx, { x: panelX, y: SLIDE_H - 0.08, w: panelW, h: 0.08, color: theme.accentOnPrimary });
  } else {
    drawCoverArt(slide, pptx, theme);
  }
  addRect(slide, pptx, { x: panelX - 0.05, y: 0, w: 0.05, h: SLIDE_H, color: theme.accentOnLight });

  addRect(slide, pptx, { x: 0.85, y: 1.12, w: 0.42, h: 0.055, color: theme.accentOnLight, objectName: '!!header-accent' });
  slide.addText('PRESENTATION', {
    x: 1.42, y: 1.01, w: 3.9, h: 0.28, fontFace: (theme && theme.numFont) || FONT_NUM, fontSize: 10, bold: true,
    charSpacing: 3, color: theme.primaryText, margin: 0
  });

  const headline = title || themeLabels(theme).defaultDeckTitle;
  const titleSize = fitFontSize(headline, {
    width: 4.25, height: 1.92, fontSize: coverTitleSize(headline), minSize: 20, lineSpacing: 1.1, bold: true
  });
  slide.addText(headline, {
    x: 0.85, y: 1.52, w: 4.25, h: 1.92, fontFace: (theme && theme.font) || FONT, fontSize: titleSize,
    bold: true, color: theme.ink, margin: 0, valign: 'top', fit: 'shrink', lineSpacingMultiple: 1.1
  });
  const safeSubtitle = coverSubtitle(headline, subtitle);
  if (safeSubtitle) {
    const subSize = fitFontSize(safeSubtitle, {
      width: 4.25, height: 0.68, fontSize: 15, minSize: 11, lineSpacing: 1.25
    });
    slide.addText(safeSubtitle, {
      x: 0.85, y: 3.6, w: 4.25, h: 0.68, fontFace: (theme && theme.font) || FONT, fontSize: subSize, color: theme.muted,
      margin: 0, fit: 'shrink', lineSpacingMultiple: 1.25
    });
  }
  addRect(slide, pptx, { x: 0.85, y: 4.6, w: 4.3, h: 0.008, color: theme.line });
  slide.addText(meta || '', {
    x: 0.85, y: 4.73, w: 4.35, h: 0.28, fontFace: (theme && theme.font) || FONT, fontSize: 9.5,
    color: theme.muted, margin: 0, fit: 'shrink'
  });
  return slide;
}

function renderCoverBleed(pptx, theme, { title, subtitle, meta }) {
  const slide = newSlide(pptx, theme, theme.primary);
  addEllipse(slide, pptx, { x: 6.1, y: -1.4, w: 5.2, h: 5.2, color: theme.accentOnPrimary, transparency: 84, objectName: '!!bg-orb-1' });
  addEllipse(slide, pptx, { x: 7.6, y: 2.1, w: 3.4, h: 3.4, color: theme.secondary, transparency: 55, objectName: '!!bg-orb-2' });
  addEllipse(slide, pptx, { x: 8.35, y: 0.55, w: 1.1, h: 1.1, color: theme.accentOnPrimary, transparency: 30 });
  addRect(slide, pptx, { x: 0.85, y: 1.12, w: 0.42, h: 0.055, color: theme.accentOnPrimary, objectName: '!!header-accent' });
  slide.addText('PRESENTATION', {
    x: 1.42, y: 1.01, w: 3.9, h: 0.28, fontFace: (theme && theme.numFont) || FONT_NUM, fontSize: 10, bold: true,
    charSpacing: 3, color: theme.accentOnPrimary, margin: 0
  });
  const headline = title || themeLabels(theme).defaultDeckTitle;
  const titleSize = fitFontSize(headline, {
    width: 6.4, height: 2.0, fontSize: coverTitleSize(headline), minSize: 20, lineSpacing: 1.1, bold: true
  });
  slide.addText(headline, {
    x: 0.85, y: 1.52, w: 6.4, h: 2.0, fontFace: (theme && theme.font) || FONT, fontSize: titleSize,
    bold: true, color: theme.onPrimary, margin: 0, valign: 'top', fit: 'shrink', lineSpacingMultiple: 1.1
  });
  const safeSubtitle = coverSubtitle(headline, subtitle);
  if (safeSubtitle) {
    const subSize = fitFontSize(safeSubtitle, {
      width: 5.6, height: 0.68, fontSize: 15, minSize: 11, lineSpacing: 1.25
    });
    slide.addText(safeSubtitle, {
      x: 0.85, y: 3.7, w: 5.6, h: 0.68, fontFace: (theme && theme.font) || FONT, fontSize: subSize,
      color: theme.onPrimary, margin: 0, fit: 'shrink', lineSpacingMultiple: 1.25
    });
  }
  addRect(slide, pptx, { x: 0.85, y: 4.72, w: 4.6, h: 0.008, color: theme.onPrimary, transparency: 60 });
  slide.addText(meta || '', {
    x: 0.85, y: 4.84, w: 5.6, h: 0.3, fontFace: (theme && theme.font) || FONT, fontSize: 9.5,
    color: theme.onPrimary, margin: 0, fit: 'shrink'
  });
  return slide;
}

function renderCoverBand(pptx, theme, { title, subtitle, meta }) {
  const slide = newSlide(pptx, theme);
  addEllipse(slide, pptx, { x: 7.4, y: 0.65, w: 1.9, h: 1.9, color: theme.secondary, transparency: 35, objectName: '!!bg-orb-1' });
  addEllipse(slide, pptx, { x: 8.35, y: 1.6, w: 0.9, h: 0.9, color: theme.accentOnLight, transparency: 20, objectName: '!!bg-orb-2' });
  addRect(slide, pptx, { x: 0, y: SLIDE_H - 1.05, w: SLIDE_W, h: 1.05, color: theme.primary });
  addRect(slide, pptx, { x: 0.85, y: 1.12, w: 0.42, h: 0.055, color: theme.accentOnLight, objectName: '!!header-accent' });
  slide.addText('PRESENTATION', {
    x: 1.42, y: 1.01, w: 3.9, h: 0.28, fontFace: (theme && theme.numFont) || FONT_NUM, fontSize: 10, bold: true,
    charSpacing: 3, color: theme.primaryText, margin: 0
  });
  const headline = title || themeLabels(theme).defaultDeckTitle;
  const titleSize = fitFontSize(headline, {
    width: 6.8, height: 1.72, fontSize: coverTitleSize(headline), minSize: 20, lineSpacing: 1.08, bold: true
  });
  slide.addText(headline, {
    x: 0.85, y: 1.52, w: 6.8, h: 1.72, fontFace: (theme && theme.font) || FONT, fontSize: titleSize,
    bold: true, color: theme.ink, margin: 0, valign: 'top', fit: 'shrink', lineSpacingMultiple: 1.08
  });
  const safeSubtitle = coverSubtitle(headline, subtitle);
  if (safeSubtitle) {
    const subSize = fitFontSize(safeSubtitle, {
      width: 6.2, height: 0.62, fontSize: 14.5, minSize: 11, lineSpacing: 1.25
    });
    slide.addText(safeSubtitle, {
      x: 0.85, y: 3.36, w: 6.2, h: 0.62, fontFace: (theme && theme.font) || FONT, fontSize: subSize,
      color: theme.muted, margin: 0, fit: 'shrink', lineSpacingMultiple: 1.25
    });
  }
  addRect(slide, pptx, { x: 0.85, y: SLIDE_H - 0.84, w: 0.42, h: 0.055, color: theme.accentOnPrimary });
  slide.addText(meta || '', {
    x: 0.85, y: SLIDE_H - 0.68, w: 6.2, h: 0.3, fontFace: (theme && theme.font) || FONT, fontSize: 11, bold: true,
    color: theme.onPrimary, margin: 0, fit: 'shrink'
  });
  return slide;
}

// ============= Table of contents =============

function drawTocPanel(slide, pptx, theme, { pageNum, total }) {
  addRect(slide, pptx, { x: 0, y: 0, w: 3.0, h: SLIDE_H, color: theme.primary });
  addEllipse(slide, pptx, { x: -1.05, y: 3.7, w: 2.5, h: 2.5, color: theme.secondary });
  addEllipse(slide, pptx, { x: 1.72, y: 0.42, w: 1.0, h: 1.0, color: theme.accentOnPrimary });
  addEllipse(slide, pptx, { x: 1.9, y: 0.6, w: 0.64, h: 0.64, color: theme.primary });
  addRect(slide, pptx, { x: 0.58, y: 1.56, w: 0.5, h: 0.06, color: theme.accentOnPrimary });
  slide.addText(themeLabels(theme).tocTitle, {
    x: 0.56, y: 1.74, w: 2.3, h: 0.82, fontFace: (theme && theme.font) || FONT, fontSize: 40, bold: true,
    color: theme.onPrimary, margin: 0
  });
  slide.addText('CONTENTS', {
    x: 0.6, y: 2.6, w: 2.3, h: 0.28, fontFace: (theme && theme.numFont) || FONT_NUM, fontSize: 10.5, bold: true,
    charSpacing: 3, color: theme.onPrimary, margin: 0
  });
  slide.addText(`${pad2(pageNum)} / ${pad2(total)}`, {
    x: 0.6, y: 4.86, w: 2.0, h: 0.28, fontFace: (theme && theme.numFont) || FONT_NUM, fontSize: 10,
    color: theme.onPrimary, margin: 0
  });
}

function tocCardCompact(slide, theme, { x, y, w, h, index, title }) {
  slide.addText(pad2(index + 1), {
    x: x + 0.2, y, w: 0.5, h, fontFace: (theme && theme.numFont) || FONT_NUM, fontSize: 16, bold: true,
    color: theme.primaryText, margin: 0, valign: 'middle'
  });
  slide.addText(title, {
    x: x + 0.74, y: y + 0.04, w: w - 0.94, h: h - 0.08, fontFace: (theme && theme.font) || FONT, fontSize: 13.5,
    color: theme.ink, margin: 0, valign: 'middle', fit: 'shrink', lineSpacingMultiple: 1.1
  });
}

function tocCardStacked(slide, pptx, theme, { x, y, w, h, index, title }) {
  slide.addText(pad2(index + 1), {
    x: x + 0.24, y: y + 0.14, w: w - 0.48, h: 0.42, fontFace: (theme && theme.numFont) || FONT_NUM, fontSize: 21,
    bold: true, color: theme.primaryText, margin: 0
  });
  addRect(slide, pptx, { x: x + 0.24, y: y + 0.6, w: 0.32, h: 0.05, color: theme.accentOnLight });
  slide.addText(title, {
    x: x + 0.24, y: y + 0.74, w: w - 0.48, h: h - 0.9, fontFace: (theme && theme.font) || FONT,
    fontSize: h >= 1.5 ? 15.5 : 14.5, bold: true, color: theme.ink,
    margin: 0, valign: 'top', fit: 'shrink', lineSpacingMultiple: 1.15
  });
}

function drawTocCard(slide, pptx, theme, props) {
  const { x, y, w, h } = props;
  addRect(slide, pptx, {
    x, y, w, h, color: theme.surface, radius: 0.09,
    line: cardLine(theme), shadow: CARD_SHADOW
  });
  if (h < 1.45) tocCardCompact(slide, theme, props);
  else tocCardStacked(slide, pptx, theme, props);
}

function renderToc(pptx, theme, { items, pageNum, total }) {
  const slide = newSlide(pptx, theme);
  drawTocPanel(slide, pptx, theme, { pageNum, total });
  const list = Array.isArray(items) ? items.slice(0, 8) : [];
  const areaX = 3.58;
  const areaY = 0.72;
  const areaW = SLIDE_W - MARGIN_X - areaX;
  const areaH = SLIDE_H - areaY - 0.62;
  if (list.length === 0) {
    slide.addText(themeLabels(theme).tocEmpty, {
      x: areaX, y: areaY + areaH / 2 - 0.2, w: areaW, h: 0.4, fontFace: (theme && theme.font) || FONT,
      fontSize: 14, color: theme.muted, align: 'center', margin: 0
    });
    return slide;
  }
  const cols = list.length <= 3 ? 1 : 2;
  const rows = Math.ceil(list.length / cols);
  const gap = rows >= 4 ? 0.16 : 0.2;
  const cardW = (areaW - gap * (cols - 1)) / cols;
  const cardH = Math.min((areaH - gap * (rows - 1)) / rows, 1.55);
  const startY = areaY + (areaH - (cardH * rows + gap * (rows - 1))) / 2;
  list.forEach((item, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    drawTocCard(slide, pptx, theme, {
      x: areaX + col * (cardW + gap),
      y: startY + row * (cardH + gap),
      w: cardW, h: cardH, index,
      title: (item && item.title) || formatLabel(themeLabels(theme).tocFallback, { n: index + 1 })
    });
  });
  return slide;
}

// ============= Bullets =============

function renderBullets(pptx, theme, page, items, ctx) {
  const slide = newSlide(pptx, theme);
  addEllipse(slide, pptx, { x: 8.55, y: 4.05, w: 2.2, h: 2.2, color: theme.primary, transparency: 95, objectName: '!!bg-orb-1' });
  const top = addHeader(slide, pptx, theme, { title: page.title, eyebrow: ctx.eyebrow, summary: page.summary });

  const list = items.slice(0, 6);
  const areaH = 4.88 - top;
  const gap = list.length > 4 ? 0.1 : 0.14;
  const rowH = Math.min(0.8, (areaH - gap * Math.max(list.length - 1, 0)) / Math.max(list.length, 1));
  const totalH = rowH * list.length + gap * Math.max(list.length - 1, 0);
  const startY = top + (areaH - totalH) / 2;
  const fontSize = list.length <= 3 ? 16.5 : list.length <= 5 ? 15.5 : 14.5;
  const numW = 0.7;
  const textX = MARGIN_X + numW;
  const textW = CONTENT_W - numW - 0.12;

  // Frameless list rows: a hairline between rows and a plain numeric column
  // replace the boxed rows so the copy carries the slide.
  list.forEach((text, index) => {
    const y = startY + index * (rowH + gap);
    if (index === 0) {
      addRect(slide, pptx, { x: MARGIN_X - 0.14, y: y + 0.12, w: 0.05, h: Math.max(rowH - 0.24, 0.22), color: theme.accentOnLight });
    }
    addRect(slide, pptx, {
      x: MARGIN_X, y: y + rowH + gap / 2 - 0.004, w: CONTENT_W, h: 0.008, color: theme.line
    });
    slide.addText(pad2(index + 1), {
      x: MARGIN_X, y, w: numW - 0.1, h: rowH, fontFace: (theme && theme.numFont) || FONT_NUM,
      fontSize: Math.min(17, fontSize + 1), bold: true, color: theme.primaryText, margin: 0, valign: 'middle'
    });
    const itemSize = fitFontSize(text, {
      width: textW, height: rowH, fontSize, minSize: 11, lineSpacing: 1.15
    });
    addPointText(slide, theme, text, {
      x: textX, y, w: textW, h: rowH, fontSize: itemSize, margin: 0, valign: 'middle',
      fit: 'shrink', lineSpacingMultiple: 1.15
    });
  });

  addFooter(slide, pptx, theme, ctx);
  return slide;
}

// ============= Cards =============

function cardColumns(count) {
  const gap = count >= 4 ? 0.2 : 0.24;
  return { gap, cardW: (CONTENT_W - gap * (count - 1)) / count };
}

function renderCards(pptx, theme, page, items, ctx) {
  const slide = newSlide(pptx, theme);
  addEllipse(slide, pptx, { x: 8.35, y: 3.85, w: 2.4, h: 2.4, color: theme.primary, transparency: 95, objectName: '!!bg-orb-1' });
  const y = addHeader(slide, pptx, theme, { title: page.title, eyebrow: ctx.eyebrow, summary: page.summary });

  const { gap, cardW } = cardColumns(items.length);
  const h = 4.88 - y;
  const fontSize = items.length === 2 ? 19 : items.length === 3 ? 16.5 : 14.5;
  const isBold = items.every((t) => t.length <= 18);
  // Frameless columns: a short accent rule, a hairline divider and one shared
  // top-aligned text band replace the boxed cards.
  const textW = cardW - 0.26;
  const headOffset = h >= 3 ? 1.12 : 1.0;
  const textH = h - headOffset - 0.24;
  const commonSize = Math.min(...items.map((text) => fitFontSize(text, {
    width: textW, height: textH, fontSize, minSize: 11, lineSpacing: 1.3
  })));
  const blockH = Math.max(...items.map((text) => estimateTextHeight(text, commonSize, textW, 1.3)));
  const blockY = y + headOffset + Math.max((textH - blockH) / 2, 0);

  items.forEach((text, index) => {
    const x = MARGIN_X + index * (cardW + gap);
    if (index > 0) {
      addRect(slide, pptx, { x: x - gap / 2 - 0.004, y: y + 0.12, w: 0.008, h: h - 0.24, color: theme.line });
    }
    addRect(slide, pptx, { x, y: y + 0.3, w: 0.5, h: 0.07, color: theme.primary });
    slide.addText(pad2(index + 1), {
      x: x + cardW - 0.8, y: y + 0.18, w: 0.8, h: 0.66, fontFace: (theme && theme.numFont) || FONT_NUM,
      fontSize: 34, bold: true, color: theme.line, align: 'right', margin: 0
    });
    addPointText(slide, theme, text, {
      x, y: blockY, w: textW, h: blockH, fontSize: commonSize, margin: 0, valign: 'top',
      fit: 'shrink', lineSpacingMultiple: 1.3
    }, { boldAll: isBold });
  });

  addFooter(slide, pptx, theme, ctx);
  return slide;
}

// ============= Stats =============

function renderStats(pptx, theme, page, metrics, ctx) {
  const slide = newSlide(pptx, theme);
  addEllipse(slide, pptx, { x: 8.75, y: 4.15, w: 2.0, h: 2.0, color: theme.primary, transparency: 95, objectName: '!!bg-orb-1' });
  const y = addHeader(slide, pptx, theme, { title: page.title, eyebrow: ctx.eyebrow, summary: page.summary });

  const { gap, cardW } = cardColumns(metrics.length);
  const h = 4.88 - y;
  const count = metrics.length;
  const pad = count >= 4 ? 0.2 : 0.26;
  const valueSize = count <= 2 ? 46 : count === 3 ? 38 : 30;
  const labelSize = count <= 2 ? 17 : count === 3 ? 15 : 13.5;
  const isTall = h >= 3;
  const valueY = y + (isTall ? 0.52 : 0.42);
  const valueH = isTall ? 0.98 : 0.84;
  const dashY = y + (isTall ? 1.62 : 1.36);
  const labelY = y + (isTall ? 1.78 : 1.5);

  metrics.forEach((metric, index) => {
    const x = MARGIN_X + index * (cardW + gap);
    addRect(slide, pptx, {
      x, y, w: cardW, h, color: theme.surfaceAlt, radius: 0.1,
      line: cardLine(theme), shadow: CARD_SHADOW
    });
    addRect(slide, pptx, { x: x + pad, y: y + 0.24, w: 0.5, h: 0.07, color: index === 0 ? theme.accentOnLight : theme.primary });
    slide.addText(metric.value, {
      x: x + pad, y: valueY, w: cardW - pad * 2, h: valueH, fontFace: (theme && theme.numFont) || FONT_NUM,
      fontSize: valueSize, bold: true, charSpacing: -0.5, color: theme.primaryText, margin: 0,
      valign: 'middle', fit: 'shrink'
    });
    addRect(slide, pptx, { x: x + pad, y: dashY, w: 0.42, h: 0.05, color: theme.accentOnLight });
    const labelW = cardW - pad * 2;
    const labelH = y + h - 0.2 - labelY;
    const itemLabelSize = fitFontSize(metric.label, {
      width: labelW, height: labelH, fontSize: labelSize, minSize: 11, lineSpacing: 1.25
    });
    slide.addText(metric.label, {
      x: x + pad, y: labelY, w: labelW, h: labelH, fontFace: (theme && theme.font) || FONT,
      fontSize: itemLabelSize, color: theme.ink, margin: 0, valign: 'middle',
      fit: 'shrink', lineSpacingMultiple: 1.25
    });
  });

  addFooter(slide, pptx, theme, ctx);
  return slide;
}

// ============= Statement / Section =============

function renderStatement(pptx, theme, page, items, ctx) {
  const slide = newSlide(pptx, theme, theme.primary);
  const onColor = theme.onPrimary;
  const text = items[0] || page.title || '';
  const summary = String(page.summary || '').trim();
  const quoteY = summary ? 1.66 : 2.02;
  const quoteH = summary ? 1.62 : 1.92;
  const baseSize = text.length > 62 ? 19 : text.length > 42 ? 22 : text.length > 30 ? 25 : text.length > 18 ? 28 : 32;
  const fontSize = fitFontSize(text, {
    width: 7.55, height: quoteH, fontSize: baseSize, minSize: 15, lineSpacing: 1.35
  });

  addEllipse(slide, pptx, { x: 7.35, y: -0.95, w: 3.6, h: 3.6, color: theme.accentOnPrimary, transparency: 82, objectName: '!!bg-orb-1' });
  addEllipse(slide, pptx, { x: 8.2, y: 0.0, w: 2.0, h: 2.0, color: theme.accentOnPrimary, transparency: 66, objectName: '!!bg-orb-2' });
  addRect(slide, pptx, { x: 0.95, y: 1.34, w: 0.07, h: 0.56, color: theme.accentOnPrimary, objectName: '!!header-accent' });
  slide.addText(page.title || '', {
    x: 1.2, y: 1.35, w: 6.8, h: 0.55, fontFace: (theme && theme.font) || FONT, fontSize: 13, bold: true,
    charSpacing: 1, color: onColor, margin: 0, valign: 'middle', fit: 'shrink'
  });
  slide.addText('“', {
    x: 0.84, y: quoteY - 0.04, w: 0.9, h: 1.1, fontFace: FONT_QUOTE, fontSize: 88, bold: true,
    color: theme.accentOnPrimary, margin: 0
  });
  slide.addText(text, {
    x: 1.66, y: quoteY, w: 7.55, h: quoteH, fontFace: (theme && theme.font) || FONT, fontSize, bold: true,
    color: onColor, margin: 0, valign: 'middle', fit: 'shrink', lineSpacingMultiple: 1.35
  });
  addRect(slide, pptx, { x: 1.66, y: summary ? 3.46 : 4.16, w: 0.72, h: 0.055, color: theme.accentOnPrimary });
  if (summary) {
    drawSummaryBox(slide, pptx, theme, {
      x: 1.66, y: 3.68, width: 7.55, summary, height: 0.68, fontSize: 14, onDark: true
    });
  }
  addFooter(slide, pptx, theme, { ...ctx, onColor: true });
  return slide;
}

function sectionSubtitle(items) {
  return items.slice(0, 2).join('  ·  ');
}

function renderSection(pptx, theme, page, items, ctx) {
  const slide = newSlide(pptx, theme, theme.primary);
  const onColor = theme.onPrimary;
  const sectionNo = sectionNumberFromTitle(page.title) || ctx.pageNum;

  addEllipse(slide, pptx, { x: 7.9, y: 3.6, w: 2.9, h: 2.9, color: theme.secondary, transparency: 35, objectName: '!!bg-orb-1' });
  slide.addText(pad2(sectionNo), {
    x: 5.9, y: 0.8, w: 3.4, h: 2.5, fontFace: (theme && theme.numFont) || FONT_NUM, fontSize: 130, bold: true,
    color: onColor, transparency: 84, margin: 0, align: 'right', valign: 'middle'
  });
  addRect(slide, pptx, { x: 0.95, y: 1.3, w: 0.62, h: 0.06, color: theme.accentOnPrimary, objectName: '!!header-accent' });
  slide.addText(`SECTION ${pad2(sectionNo)}`, {
    x: 0.95, y: 1.48, w: 5.0, h: 0.3, fontFace: (theme && theme.numFont) || FONT_NUM, fontSize: 10.5, bold: true,
    charSpacing: 3, color: theme.accentOnPrimary, margin: 0
  });
  slide.addText(page.title || '', {
    x: 0.95, y: 1.9, w: 7.0, h: 0.92, fontFace: (theme && theme.font) || FONT, fontSize: 38, bold: true,
    color: onColor, margin: 0, valign: 'middle', fit: 'shrink'
  });
  const summary = String(page.summary || '').trim();
  if (summary) {
    drawSummaryBox(slide, pptx, theme, {
      x: 0.95, y: 2.98, width: 6.4, summary, height: 0.72, fontSize: 15, onDark: true
    });
    const detail = sectionSubtitle(items);
    if (detail) {
      slide.addText(detail, {
        x: 0.95, y: 3.84, w: 6.2, h: 0.5, fontFace: (theme && theme.font) || FONT, fontSize: 13, color: onColor,
        margin: 0, fit: 'shrink', lineSpacingMultiple: 1.25
      });
    }
  } else {
    const subtitle = sectionSubtitle(items);
    if (subtitle) {
      slide.addText(subtitle, {
        x: 0.95, y: 3.0, w: 5.8, h: 0.8, fontFace: (theme && theme.font) || FONT, fontSize: 16, color: onColor,
        margin: 0, fit: 'shrink', lineSpacingMultiple: 1.25
      });
    }
  }
  addFooter(slide, pptx, theme, { ...ctx, onColor: true });
  return slide;
}

// ============= Image + bullets =============

function drawImageList(slide, pptx, theme, items, { top, x, width }) {
  const list = items.slice(0, 6);
  const areaH = 4.86 - top;
  const gap = list.length >= 4 ? 0.07 : 0.1;
  const rowH = Math.min(0.78, (areaH - gap * Math.max(list.length - 1, 0)) / Math.max(list.length, 1));
  const totalH = rowH * list.length + gap * Math.max(list.length - 1, 0);
  const startY = top + (areaH - totalH) / 2;
  const fontSize = list.length <= 2 ? 16 : list.length <= 4 ? 15 : 14;
  const textX = x + 0.62;
  const itemW = width - 0.62;

  list.forEach((text, index) => {
    const y = startY + index * (rowH + gap);
    addRect(slide, pptx, {
      x, y: y + (rowH - 0.34) / 2, w: 0.045, h: 0.34,
      color: index === 0 ? theme.primary : theme.line
    });
    slide.addText(pad2(index + 1), {
      x: x + 0.16, y, w: 0.42, h: rowH, fontFace: (theme && theme.numFont) || FONT_NUM, fontSize: 11.5,
      bold: true, color: index === 0 ? theme.primaryText : theme.muted, margin: 0, valign: 'middle'
    });
    const itemSize = fitFontSize(text, {
      width: itemW, height: rowH, fontSize, minSize: 11, lineSpacing: 1.18
    });
    addPointText(slide, theme, text, {
      x: textX, y, w: itemW, h: rowH, fontSize: itemSize, margin: 0, valign: 'middle',
      fit: 'shrink', lineSpacingMultiple: 1.18
    });
    if (index < list.length - 1) {
      addRect(slide, pptx, {
        x: textX, y: y + rowH + gap / 2 - 0.004, w: Math.max(width - 0.72, 0.5), h: 0.008, color: theme.line
      });
    }
  });
}

function renderImageSplit(pptx, theme, page, items, ctx) {
  const slide = newSlide(pptx, theme);
  const imgW = imageFrameWidth(SLIDE_H);
  const imgX = SLIDE_W - imgW;
  const textW = imgX - MARGIN_X - 0.35;

  addCoverImage(slide, pptx, {
    data: ctx.imageData, x: imgX, y: 0, w: imgW, h: SLIDE_H,
    width: ctx.imageWidth, height: ctx.imageHeight, altText: page.title || themeLabels(theme).imageAlt,
    objectName: '!!hero-image'
  });
  addRect(slide, pptx, { x: imgX, y: 0, w: 0.07, h: SLIDE_H, color: theme.primary });
  addRect(slide, pptx, { x: imgX - 0.08, y: 0.72, w: 0.15, h: 0.72, color: theme.accentOnLight });

  const top = addHeader(slide, pptx, theme, {
    title: page.title, eyebrow: ctx.eyebrow, width: textW, titleSize: 22, summary: page.summary
  });
  drawImageList(slide, pptx, theme, items, { top, x: MARGIN_X, width: textW });
  addFooter(slide, pptx, theme, { ...ctx, width: textW });
  return slide;
}

// Bleed variant: no rounded corners, no separator strip, and a large ghost
// page number sits behind the copy as a structural anchor.
function renderImageBleed(pptx, theme, page, items, ctx) {
  const slide = newSlide(pptx, theme);
  const imgW = imageFrameWidth(SLIDE_H);
  const imgX = SLIDE_W - imgW;
  const textW = imgX - MARGIN_X - 0.35;

  addCoverImage(slide, pptx, {
    data: ctx.imageData, x: imgX, y: 0, w: imgW, h: SLIDE_H,
    width: ctx.imageWidth, height: ctx.imageHeight, altText: page.title || themeLabels(theme).imageAlt,
    objectName: '!!hero-image'
  });
  // Ghost number is drawn first so the title and list stay above it.
  slide.addText(pad2(ctx.pageNum), {
    x: MARGIN_X - 0.02, y: 1.66, w: 2.4, h: 1.7, fontFace: (theme && theme.numFont) || FONT_NUM,
    fontSize: 108, bold: true, color: theme.primary, transparency: 92, margin: 0, valign: 'top'
  });
  const top = addHeader(slide, pptx, theme, {
    title: page.title, eyebrow: ctx.eyebrow, width: textW, titleSize: 22
  });
  drawImageList(slide, pptx, theme, items, { top: top + 0.1, x: MARGIN_X, width: textW });
  addFooter(slide, pptx, theme, { ...ctx, width: textW });
  return slide;
}

function renderImage(pptx, theme, page, items, ctx) {
  return String(page.summary || '').trim()
    ? renderImageSplit(pptx, theme, page, items, ctx)
    : renderImageBleed(pptx, theme, page, items, ctx);
}

// ============= Semantic diagram =============

// Drawn from a neutral shape list (diagram-engine) as native, editable shapes;
// the live preview paints the very same list as SVG.
function renderDiagram(pptx, theme, page, items, ctx, diagramSpec) {
  const spec = diagramSpec === undefined ? resolveDiagram(page, items) : diagramSpec;
  const hasSummary = Boolean(String(page.summary || '').trim());
  if (spec && spec.kind === 'infographic' && ctx.diagramImage) {
    const slide = newSlide(pptx, theme);
    addHeader(slide, pptx, theme, { title: page.title, eyebrow: ctx.eyebrow, summary: page.summary });
    const area = diagramArea(hasSummary);
    slide.addImage({ data: ctx.diagramImage, x: area.x, y: area.y, w: area.w, h: area.h, sizing: { type: 'contain', w: area.w, h: area.h } });
    addFooter(slide, pptx, theme, ctx);
    return slide;
  }
  const result = spec ? buildDiagramShapes({
    spec, theme, pageNum: ctx.pageNum, title: page.title, hasSummary
  }) : null;
  if (!result) return renderBullets(pptx, theme, page, items, ctx);
  const slide = newSlide(pptx, theme);
  addHeader(slide, pptx, theme, { title: page.title, eyebrow: ctx.eyebrow, summary: page.summary });
  drawDiagramPptx(slide, pptx, result, theme, { style: ctx.diagramStyle });
  addFooter(slide, pptx, theme, ctx);
  return slide;
}

// ============= Closing =============

function renderClosing(pptx, theme, { title, subtitle, pageNum, total, footerText }) {
  const slide = newSlide(pptx, theme, theme.primary);
  const onColor = theme.onPrimary;

  addEllipse(slide, pptx, { x: 6.75, y: 0.7, w: 3.35, h: 3.35, color: theme.accentOnPrimary, transparency: 82, objectName: '!!bg-orb-1' });
  addEllipse(slide, pptx, { x: 7.75, y: 2.85, w: 1.3, h: 1.3, color: theme.accentOnPrimary, objectName: '!!bg-orb-2' });
  addEllipse(slide, pptx, { x: 8.02, y: 3.12, w: 0.76, h: 0.76, color: theme.primary });
  addRect(slide, pptx, { x: 0.95, y: 1.56, w: 0.62, h: 0.06, color: theme.accentOnPrimary, objectName: '!!header-accent' });
  slide.addText('THANK YOU', {
    x: 0.95, y: 1.74, w: 4.8, h: 0.32, fontFace: (theme && theme.numFont) || FONT_NUM, fontSize: 11, bold: true,
    charSpacing: 3.5, color: theme.accentOnPrimary, margin: 0
  });
  slide.addText(title || themeLabels(theme).closingTitle, {
    x: 0.95, y: 2.18, w: 5.3, h: 1.18, fontFace: (theme && theme.font) || FONT, fontSize: 42, bold: true,
    color: onColor, margin: 0, fit: 'shrink', valign: 'middle'
  });
  if (subtitle) {
    slide.addText(subtitle, {
      x: 0.95, y: 3.48, w: 4.95, h: 0.64, fontFace: (theme && theme.font) || FONT, fontSize: 15,
      color: onColor, margin: 0, fit: 'shrink', lineSpacingMultiple: 1.25
    });
  }
  addFooter(slide, pptx, theme, { pageNum, total, footerText, onColor: true });
  return slide;
}

// ============= Dispatcher =============

function renderContentSlide(pptx, theme, page, ctx) {
  const items = normalizeItems(page.content);
  const safePage = { ...page, title: page.title || '' };
  // Resolve the page's diagram once: the dispatcher, the image-compatibility
  // check and the diagram renderer all need the same answer.
  const diagramSpec = resolveDiagram(safePage, items);
  const layout = selectContentLayout(safePage, items, Boolean(ctx.imageData), diagramSpec);

  switch (layout) {
    case 'image':
      return renderImage(pptx, theme, safePage, items, ctx);
    case 'stats':
      return renderStats(pptx, theme, safePage, items.map(parseMetric), ctx);
    case 'chart':
      return renderChart(pptx, theme, safePage, parseChartSeries(items), ctx);
    case 'line':
      return renderLineChart(pptx, theme, safePage, parseChartSeries(items), ctx);
    case 'pie':
      return renderPieChart(pptx, theme, safePage, parseChartSeries(items), ctx);
    case 'table':
      return renderTable(pptx, theme, safePage, parseTable(items), ctx);
    case 'steps':
      return renderSteps(pptx, theme, safePage, parseSteps(items), ctx);
    case 'compare':
      return renderCompare(pptx, theme, safePage, parseCompare(safePage, items, themeLabels(theme)), ctx);
    case 'funnel':
      return renderFunnel(pptx, theme, safePage, parseFunnel(safePage, items), ctx);
    case 'timeline_horizontal':
      return renderTimeline(pptx, theme, safePage, parseTimeline(items), ctx);
    case 'layer_stack':
      return renderLayerStack(pptx, theme, safePage, parseLayerStack(safePage, items), ctx);
    case 'bento_asymmetric':
      return renderBento(pptx, theme, safePage, parseBento(items), ctx);
    case 'diagram':
      return renderDiagram(pptx, theme, safePage, items, ctx, diagramSpec);
    case 'section':
      return renderSection(pptx, theme, safePage, items, ctx);
    case 'statement':
      return renderStatement(pptx, theme, safePage, items, ctx);
    case 'cards':
      return renderCards(pptx, theme, safePage, items, ctx);
    default:
      return renderBullets(pptx, theme, safePage, items, ctx);
  }
}

module.exports = {
  renderCover,
  renderToc,
  renderContentSlide,
  renderClosing,
  selectContentLayout,
  supportsImageLayout,
  normalizeItems,
  parseMetric
};
