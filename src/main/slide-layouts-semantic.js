// Semantic layouts: horizontal timeline, layered architecture stack, asymmetric
// bento grid and funnel / pyramid bands. They share the header / footer shell
// of the core layouts and keep every element native and editable in PPTX.
const {
  MARGIN_X, CONTENT_W, FONT, FONT_NUM,
  pad2, addRect, addBadge, addFooter, addHeader, newSlide, fitFontSize
} = require('./slide-kit');

function cardLine(theme, width = 0.75) {
  return { color: theme.line, width };
}

function formatNumber(value) {
  if (!Number.isFinite(value)) return '';
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function formatValue(value, unit) {
  return `${formatNumber(value)}${unit || ''}`;
}

// ============= Horizontal timeline =============

function drawTimelineNode(slide, pptx, theme, { x, centerY, index }) {
  const node = 0.46;
  addBadge(slide, pptx, theme, {
    x, y: centerY - node / 2, size: node, text: pad2(index + 1), fontSize: 10
  });
}

function drawTimelineColumn(slide, pptx, theme, step, { x, top, trackY, colW, bodyH, index }) {
  slide.addText(step.label, {
    x, y: top, w: colW - 0.1, h: 0.3, fontFace: (theme && theme.numFont) || FONT_NUM,
    fontSize: 12.5, bold: true, color: theme.primaryText, margin: 0, valign: 'middle', fit: 'shrink'
  });
  drawTimelineNode(slide, pptx, theme, { x, centerY: trackY, index });
  const bodyY = trackY + 0.46;
  addRect(slide, pptx, { x, y: bodyY, w: 0.34, h: 0.05, color: theme.accentOnLight });
  const bodySize = fitFontSize(step.body, {
    width: colW - 0.1, height: bodyH - 0.24, fontSize: 13.5, minSize: 11, lineSpacing: 1.3
  });
  slide.addText(step.body, {
    x, y: bodyY + 0.2, w: colW - 0.1, h: bodyH - 0.24, fontFace: (theme && theme.font) || FONT,
    fontSize: bodySize, color: theme.ink, margin: 0, valign: 'top', fit: 'shrink', lineSpacingMultiple: 1.3
  });
}

function renderTimeline(pptx, theme, page, steps, ctx) {
  const slide = newSlide(pptx, theme);
  const top = addHeader(slide, pptx, theme, { title: page.title, eyebrow: ctx.eyebrow, summary: page.summary });
  const gap = 0.24;
  const colW = (CONTENT_W - gap * (steps.length - 1)) / steps.length;
  const trackY = top + 0.74;
  const firstX = MARGIN_X + 0.23;
  const lastX = MARGIN_X + (steps.length - 1) * (colW + gap) + 0.23;
  addRect(slide, pptx, { x: firstX, y: trackY - 0.012, w: lastX - firstX, h: 0.024, color: theme.line });
  addRect(slide, pptx, {
    x: firstX, y: trackY - 0.014, w: Math.min(lastX - firstX, 0.5), h: 0.028, color: theme.primary
  });
  const bodyH = Math.max(4.88 - (trackY + 0.46), 0.6);
  steps.forEach((step, index) => {
    const x = MARGIN_X + index * (colW + gap);
    drawTimelineColumn(slide, pptx, theme, step, { x, top, trackY, colW, bodyH, index });
  });
  addFooter(slide, pptx, theme, ctx);
  return slide;
}

// ============= Layered architecture stack =============

function drawLayerBand(slide, pptx, theme, layer, { index, count, top }) {
  const gap = 0.14;
  const areaH = 4.88 - top;
  const bandH = Math.min(0.92, (areaH - gap * (count - 1)) / count);
  const totalH = bandH * count + gap * (count - 1);
  const y = top + (areaH - totalH) / 2 + index * (bandH + gap);
  const isPrimary = index === 0;
  addRect(slide, pptx, {
    x: MARGIN_X, y, w: CONTENT_W, h: bandH, color: isPrimary ? theme.primary : theme.surfaceAlt,
    radius: 0.08, line: isPrimary ? null : cardLine(theme)
  });
  addRect(slide, pptx, {
    x: MARGIN_X, y, w: 0.07, h: bandH, color: isPrimary ? theme.accentOnPrimary : theme.primary
  });
  const labelW = 1.85;
  slide.addText(layer.label, {
    x: MARGIN_X + 0.26, y, w: labelW, h: bandH, fontFace: (theme && theme.font) || FONT,
    fontSize: 14.5, bold: true, color: isPrimary ? theme.onPrimary : theme.primaryText,
    margin: 0, valign: 'middle', fit: 'shrink'
  });
  addRect(slide, pptx, {
    x: MARGIN_X + 0.26 + labelW + 0.12, y: y + 0.2, w: 0.008, h: bandH - 0.4,
    color: isPrimary ? theme.onPrimary : theme.line, transparency: isPrimary ? 60 : 0
  });
  const bodyX = MARGIN_X + 0.26 + labelW + 0.32;
  const bodyW = MARGIN_X + CONTENT_W - 0.24 - bodyX;
  const bodySize = fitFontSize(layer.body, {
    width: bodyW, height: bandH - 0.16, fontSize: 13, minSize: 11, lineSpacing: 1.2
  });
  slide.addText(layer.body, {
    x: bodyX, y, w: bodyW, h: bandH, fontFace: (theme && theme.font) || FONT, fontSize: bodySize,
    color: isPrimary ? theme.onPrimary : theme.ink, margin: 0, valign: 'middle',
    fit: 'shrink', lineSpacingMultiple: 1.2
  });
}

function renderLayerStack(pptx, theme, page, layers, ctx) {
  const slide = newSlide(pptx, theme);
  const top = addHeader(slide, pptx, theme, { title: page.title, eyebrow: ctx.eyebrow, summary: page.summary });
  layers.forEach((layer, index) => {
    drawLayerBand(slide, pptx, theme, layer, { index, count: layers.length, top });
  });
  addFooter(slide, pptx, theme, ctx);
  return slide;
}

// ============= Asymmetric bento grid =============

function drawBentoCell(slide, pptx, theme, card, { x, y, w, h, isHero }) {
  const pad = isHero ? 0.36 : 0.24;
  addRect(slide, pptx, {
    x, y, w, h, color: isHero ? theme.primary : theme.surfaceAlt,
    radius: 0.12, line: isHero ? null : cardLine(theme)
  });
  addRect(slide, pptx, {
    x: x + pad, y: y + pad, w: 0.42, h: 0.06,
    color: isHero ? theme.accentOnPrimary : theme.primary
  });
  const color = isHero ? theme.onPrimary : theme.ink;
  const labelH = isHero ? 0.62 : 0.36;
  slide.addText(card.prefix, {
    x: x + pad, y: y + pad + 0.18, w: w - pad * 2, h: labelH,
    fontFace: (theme && theme.font) || FONT, fontSize: isHero ? 24 : 14, bold: true,
    color, margin: 0, valign: 'middle', fit: 'shrink'
  });
  const detailY = y + pad + 0.18 + labelH + 0.04;
  const detailH = Math.max(y + h - pad - detailY, 0.3);
  const detailSize = fitFontSize(card.detail, {
    width: w - pad * 2, height: detailH, fontSize: isHero ? 15 : 12, minSize: 11, lineSpacing: 1.25
  });
  slide.addText(card.detail, {
    x: x + pad, y: detailY, w: w - pad * 2, h: detailH, fontFace: (theme && theme.font) || FONT,
    fontSize: detailSize, color, margin: 0, valign: 'top', fit: 'shrink', lineSpacingMultiple: 1.25
  });
}

function renderBento(pptx, theme, page, cards, ctx) {
  const slide = newSlide(pptx, theme);
  const top = addHeader(slide, pptx, theme, { title: page.title, eyebrow: ctx.eyebrow, summary: page.summary });
  const gap = 0.2;
  const areaH = 4.88 - top;
  const heroW = (CONTENT_W - gap) * 0.46;
  drawBentoCell(slide, pptx, theme, cards[0], {
    x: MARGIN_X, y: top, w: heroW, h: areaH, isHero: true
  });
  const rest = cards.slice(1);
  const rightX = MARGIN_X + heroW + gap;
  const rightW = CONTENT_W - heroW - gap;
  const cols = rest.length <= 3 ? 1 : 2;
  const rows = Math.ceil(rest.length / cols);
  const cellW = (rightW - gap * (cols - 1)) / cols;
  const cellH = (areaH - gap * (rows - 1)) / rows;
  rest.forEach((card, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    drawBentoCell(slide, pptx, theme, card, {
      x: rightX + col * (cellW + gap),
      y: top + row * (cellH + gap),
      w: cellW, h: cellH, isHero: false
    });
  });
  addFooter(slide, pptx, theme, ctx);
  return slide;
}

// ============= Funnel / pyramid =============

function drawFunnelBand(slide, pptx, theme, { x, y, w, h, label, value, unit }) {
  addRect(slide, pptx, { x, y, w, h, color: theme.primary, radius: 0.06 });
  const text = `${label}  ·  ${formatValue(value, unit)}`;
  const size = fitFontSize(text, { width: w - 0.4, height: h, fontSize: 14, minSize: 11, lineSpacing: 1.1 });
  slide.addText(text, {
    x, y, w, h, fontFace: (theme && theme.font) || FONT, fontSize: size, bold: true,
    color: theme.onPrimary, align: 'center', valign: 'middle', margin: 0, fit: 'shrink'
  });
}

function funnelGeometry(series, top) {
  const rows = series.labels.length;
  const areaH = 4.88 - top;
  const gap = 0.12;
  const bandH = Math.min(0.78, (areaH - gap * (rows - 1)) / rows);
  const totalH = bandH * rows + gap * (rows - 1);
  const maxW = CONTENT_W * 0.86;
  const minW = CONTENT_W * 0.32;
  return { rows, gap, bandH, startY: top + (areaH - totalH) / 2, maxW, minW };
}

function renderFunnel(pptx, theme, page, series, ctx) {
  const slide = newSlide(pptx, theme);
  const top = addHeader(slide, pptx, theme, { title: page.title, eyebrow: ctx.eyebrow, summary: page.summary });
  const { gap, bandH, startY, maxW, minW } = funnelGeometry(series, top);
  series.labels.forEach((label, index) => {
    const value = series.values[index];
    const ratio = series.maxValue > 0 ? Math.min(Math.max(value / series.maxValue, 0), 1) : 1;
    const w = minW + (maxW - minW) * ratio;
    drawFunnelBand(slide, pptx, theme, {
      x: MARGIN_X + (CONTENT_W - w) / 2,
      y: startY + index * (bandH + gap),
      w, h: bandH, label, value, unit: series.unit
    });
  });
  addFooter(slide, pptx, theme, ctx);
  return slide;
}

module.exports = {
  renderTimeline,
  renderLayerStack,
  renderBento,
  renderFunnel
};
