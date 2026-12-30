// Data-driven and structural layouts: native bar / line / pie charts, native
// tables, step roadmap and two-panel comparison. They reuse the same header /
// footer shell as the core layouts so the deck keeps one visual system.
const {
  SLIDE_W, MARGIN_X, CONTENT_W, FONT, FONT_NUM, CARD_SHADOW,
  pad2, addRect, addEllipse, addBadge, addFooter, addHeader, newSlide, fitFontSize
} = require('./slide-kit');
const { themeLabels, formatLabel } = require('./deck-labels');
const { detectChartKind } = require('./slide-content');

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

function unitCaption(theme, series) {
  const labels = themeLabels(theme);
  return formatLabel(labels.chartUnit, { unit: series.unit || labels.chartDefaultUnit });
}

function baseChartOptions(theme) {
  return {
    chartColors: [theme.primary],
    showLegend: false,
    showTitle: false,
    catAxisLabelColor: theme.ink,
    catAxisLabelFontFace: (theme && theme.font) || FONT,
    catAxisLabelFontSize: 12,
    catAxisLineShow: false,
    valAxisHidden: true,
    valAxisLineShow: false,
    catGridLine: { style: 'none' },
    valGridLine: { style: 'none' },
    chartArea: { fill: { color: theme.surface }, roundedCorners: false },
    plotArea: { fill: { color: theme.surface } }
  };
}

function drawChartFrame(slide, pptx, theme, series, top) {
  const cardX = MARGIN_X;
  const cardY = top;
  const cardW = 5.45;
  const cardH = 4.88 - top;
  addRect(slide, pptx, {
    x: cardX, y: cardY, w: cardW, h: cardH, color: theme.surface, radius: 0.1,
    line: cardLine(theme), shadow: CARD_SHADOW
  });
  slide.addText(unitCaption(theme, series), {
    x: cardX + cardW - 1.75, y: cardY + 0.12, w: 1.55, h: 0.24, fontFace: (theme && theme.font) || FONT,
    fontSize: 9, color: theme.muted, align: 'right', margin: 0, fit: 'shrink'
  });
  return { x: cardX + 0.14, y: cardY + 0.32, w: cardW - 0.28, h: cardH - 0.42 };
}

// ============= Native bar / line charts =============

function barChartOptions(theme, box) {
  const labels = themeLabels(theme);
  return {
    ...box,
    ...baseChartOptions(theme),
    barDir: 'bar',
    barGrouping: 'clustered',
    barGapWidthPct: 55,
    showValue: true,
    dataLabelPosition: 'outEnd',
    dataLabelColor: theme.ink,
    dataLabelFontFace: (theme && theme.font) || FONT,
    dataLabelFontSize: 11,
    dataLabelFontBold: true,
    dataLabelFormatCode: 'General',
    name: labels.chartDefaultUnit
  };
}

function lineChartOptions(theme, box) {
  return {
    ...box,
    ...baseChartOptions(theme),
    lineSize: 2.5,
    lineSmooth: false,
    showValue: true,
    dataLabelPosition: 't',
    dataLabelColor: theme.ink,
    dataLabelFontFace: (theme && theme.font) || FONT,
    dataLabelFontSize: 10.5,
    dataLabelFontBold: true,
    dataLabelFormatCode: 'General'
  };
}

function areaChartOptions(theme, box) {
  return {
    ...box,
    ...baseChartOptions(theme),
    lineSize: 2.5,
    lineSmooth: false,
    // The filled area under the curve.
    chartColorsOpacity: 35,
    showValue: true,
    dataLabelPosition: 't',
    dataLabelColor: theme.ink,
    dataLabelFontFace: (theme && theme.font) || FONT,
    dataLabelFontSize: 10.5,
    dataLabelFontBold: true,
    dataLabelFormatCode: 'General'
  };
}

function drawChartCard(slide, pptx, theme, series, top, kind = 'bar') {
  const box = drawChartFrame(slide, pptx, theme, series, top);
  const labels = themeLabels(theme);
  const chartType = kind === 'area'
    ? pptx.ChartType.area
    : (kind === 'line' ? pptx.ChartType.line : pptx.ChartType.bar);
  const options = kind === 'area'
    ? areaChartOptions(theme, box)
    : (kind === 'line' ? lineChartOptions(theme, box) : barChartOptions(theme, box));
  slide.addChart(chartType, [{
    name: series.unit || labels.chartDefaultUnit,
    labels: series.labels,
    values: series.values
  }], options);
}

function drawInsightRow(slide, theme, { x, y, w, label, value }) {
  slide.addText(label, {
    x, y, w: 0.82, h: 0.32, fontFace: (theme && theme.font) || FONT, fontSize: 10.5, color: theme.onPrimary,
    margin: 0, valign: 'middle'
  });
  slide.addText(value, {
    x: x + 0.82, y, w: w - 0.82, h: 0.32, fontFace: (theme && theme.numFont) || FONT_NUM, fontSize: 12.5, bold: true,
    color: theme.onPrimary, align: 'right', margin: 0, valign: 'middle', fit: 'shrink'
  });
}

function drawInsightPanel(slide, pptx, theme, series, top) {
  const labels = themeLabels(theme);
  const x = 6.35;
  const y = top;
  const w = 2.95;
  const h = 4.88 - top;
  const pad = 0.28;
  const innerW = w - pad * 2;
  addRect(slide, pptx, { x, y, w, h, color: theme.primary, radius: 0.1 });
  slide.addText(labels.insightKicker, {
    x: x + pad, y: y + 0.18, w: innerW, h: 0.24, fontFace: (theme && theme.numFont) || FONT_NUM, fontSize: 9,
    bold: true, charSpacing: 2.5, color: theme.onPrimary, margin: 0
  });
  slide.addText(formatValue(series.maxValue, series.unit), {
    x: x + pad, y: y + 0.42, w: innerW, h: 0.62, fontFace: (theme && theme.numFont) || FONT_NUM, fontSize: 30,
    bold: true, color: theme.onPrimary, margin: 0, valign: 'middle', fit: 'shrink'
  });
  slide.addText(formatLabel(labels.insightMax, { label: series.labels[series.maxIndex] }), {
    x: x + pad, y: y + 1.04, w: innerW, h: 0.3, fontFace: (theme && theme.font) || FONT, fontSize: 13,
    bold: true, color: theme.onPrimary, margin: 0, fit: 'shrink'
  });
  addRect(slide, pptx, { x: x + pad, y: y + 1.42, w: innerW, h: 0.008, color: theme.onPrimary, transparency: 65 });
  drawInsightRow(slide, theme, {
    x: x + pad, y: y + 1.52, w: innerW, label: labels.insightAverage,
    value: formatValue(series.average, series.unit)
  });
  drawInsightRow(slide, theme, {
    x: x + pad, y: y + 1.9, w: innerW, label: labels.insightLowest,
    value: `${formatValue(series.minValue, series.unit)} · ${series.labels[series.minIndex]}`
  });
  slide.addText(formatLabel(labels.insightFoot, {
    range: formatValue(series.maxValue - series.minValue, series.unit),
    count: series.values.length
  }), {
    x: x + pad, y: y + 2.26, w: innerW, h: 0.24, fontFace: (theme && theme.font) || FONT, fontSize: 9,
    color: theme.onPrimary, margin: 0, fit: 'shrink'
  });
}

function renderChart(pptx, theme, page, series, ctx) {
  const slide = newSlide(pptx, theme);
  const top = addHeader(slide, pptx, theme, { title: page.title, eyebrow: ctx.eyebrow, summary: page.summary });
  drawChartCard(slide, pptx, theme, series, top, detectChartKind(page.title));
  drawInsightPanel(slide, pptx, theme, series, top);
  addFooter(slide, pptx, theme, ctx);
  return slide;
}

function renderLineChart(pptx, theme, page, series, ctx) {
  const slide = newSlide(pptx, theme);
  const top = addHeader(slide, pptx, theme, { title: page.title, eyebrow: ctx.eyebrow, summary: page.summary });
  drawChartCard(slide, pptx, theme, series, top, detectChartKind(page.title));
  drawInsightPanel(slide, pptx, theme, series, top);
  addFooter(slide, pptx, theme, ctx);
  return slide;
}

// ============= Native pie chart + share list =============

// Slice palette: brand tones first, then neutral text tones so every slice
// stays distinguishable on light surfaces without relying on pale tints.
function piePalette(theme) {
  return [
    theme.primary, theme.secondary, theme.accentOnLight,
    theme.primaryText, theme.muted, theme.accent
  ];
}

function shareListRows(theme, series, palette) {
  const total = series.total > 0 ? series.total : 1;
  return series.labels.map((label, index) => {
    const value = series.values[index];
    const share = Math.round((value / total) * 1000) / 10;
    return {
      label,
      value,
      share,
      color: palette[index % palette.length],
      text: `${formatValue(value, series.unit)} · ${formatNumber(share)}%`
    };
  });
}

function drawShareRow(slide, pptx, theme, row, { x, y, w }) {
  addRect(slide, pptx, { x, y: y + 0.13, w: 0.12, h: 0.12, color: row.color, radius: 0.02 });
  slide.addText(row.label, {
    x: x + 0.22, y, w: w - 1.75, h: 0.38, fontFace: (theme && theme.font) || FONT, fontSize: 11.5, bold: true,
    color: theme.ink, margin: 0, valign: 'middle', fit: 'shrink'
  });
  slide.addText(row.text, {
    x: x + w - 1.55, y, w: 1.55, h: 0.38, fontFace: (theme && theme.numFont) || FONT_NUM, fontSize: 10.5, bold: true,
    color: theme.primaryText, align: 'right', margin: 0, valign: 'middle', fit: 'shrink'
  });
}

function drawPieCard(slide, pptx, theme, series, top, kind = 'pie') {
  const box = drawChartFrame(slide, pptx, theme, series, top);
  const palette = piePalette(theme);
  slide.addChart(kind === 'doughnut' ? pptx.ChartType.doughnut : pptx.ChartType.pie, [{
    name: series.unit || themeLabels(theme).chartDefaultUnit,
    labels: series.labels,
    values: series.values
  }], {
    ...box,
    chartColors: palette,
    showLegend: false,
    showTitle: false,
    showValue: false,
    showPercent: false,
    showLeaderLines: false,
    // A ring keeps the hole empty, a pie fills it.
    holeSize: kind === 'doughnut' ? 58 : undefined,
    dataBorder: { pt: 1.5, color: theme.surface },
    chartArea: { fill: { color: theme.surface }, roundedCorners: false },
    plotArea: { fill: { color: theme.surface } }
  });
}

function drawSharePanel(slide, pptx, theme, series, top) {
  const labels = themeLabels(theme);
  const palette = piePalette(theme);
  const rows = shareListRows(theme, series, palette);
  const x = 6.35;
  const y = top;
  const w = 2.95;
  const h = 4.88 - top;
  const pad = 0.26;
  const innerW = w - pad * 2;
  addRect(slide, pptx, {
    x, y, w, h, color: theme.surfaceAlt, radius: 0.1, line: cardLine(theme), shadow: CARD_SHADOW
  });
  slide.addText(labels.pieShareLabel, {
    x: x + pad, y: y + 0.16, w: innerW, h: 0.28, fontFace: (theme && theme.font) || FONT, fontSize: 11,
    bold: true, color: theme.primaryText, margin: 0, charSpacing: 1
  });
  addRect(slide, pptx, { x: x + pad, y: y + 0.5, w: innerW, h: 0.008, color: theme.line });
  const rowH = Math.min(0.5, (h - 0.7) / Math.max(rows.length, 1));
  rows.forEach((row, index) => {
    drawShareRow(slide, pptx, theme, row, {
      x: x + pad, y: y + 0.6 + index * rowH, w: innerW
    });
  });
}

function renderPieChart(pptx, theme, page, series, ctx) {
  const slide = newSlide(pptx, theme);
  const top = addHeader(slide, pptx, theme, { title: page.title, eyebrow: ctx.eyebrow, summary: page.summary });
  drawPieCard(slide, pptx, theme, series, top, detectChartKind(page.title));
  drawSharePanel(slide, pptx, theme, series, top);
  addFooter(slide, pptx, theme, ctx);
  return slide;
}

// ============= Native table =============

function tableCell(text, options) {
  return { text: String(text ?? ''), options };
}

function buildTableRows(theme, table) {
  const labels = themeLabels(theme);
  const header = table.header.map((cell) => tableCell(cell, {
    fill: { color: theme.primary },
    color: theme.onPrimary,
    bold: true,
    fontSize: 12.5
  }));
  const body = table.rows.map((row, rowIndex) => row.map((cell) => tableCell(cell, {
    fill: { color: rowIndex % 2 === 0 ? theme.surfaceAlt : theme.surface },
    color: theme.ink,
    bold: false,
    fontSize: labels.code === 'en' ? 11.5 : 12
  })));
  return [header, ...body];
}

function renderTable(pptx, theme, page, table, ctx) {
  const slide = newSlide(pptx, theme);
  const top = addHeader(slide, pptx, theme, { title: page.title, eyebrow: ctx.eyebrow, summary: page.summary });
  const areaH = 4.88 - top;
  const rowCount = table.rows.length + 1;
  const rowH = Math.min(0.62, areaH / rowCount);
  addRect(slide, pptx, {
    x: MARGIN_X - 0.12, y: top - 0.05, w: CONTENT_W + 0.24, h: rowH * rowCount + 0.1,
    color: theme.surface, radius: 0.08, line: cardLine(theme), shadow: CARD_SHADOW
  });
  slide.addTable(buildTableRows(theme, table), {
    x: MARGIN_X, y: top, w: CONTENT_W,
    // The column widths follow the content instead of sharing the width evenly.
    colW: (table.colWidths || Array(table.columns).fill(100 / table.columns)).map((share) => (CONTENT_W * share) / 100),
    rowH,
    fontFace: (theme && theme.font) || FONT,
    fontSize: 12,
    color: theme.ink,
    border: { type: 'solid', pt: 0.75, color: theme.line },
    align: 'left',
    valign: 'middle',
    margin: 0.08,
    autoPage: false
  });
  addFooter(slide, pptx, theme, ctx);
  return slide;
}

// ============= Step roadmap =============

function stepColumns(count) {
  const gap = count >= 5 ? 0.18 : 0.22;
  return { gap, colW: (CONTENT_W - gap * (count - 1)) / count };
}

function drawStepCard(slide, pptx, theme, { x, y, w, h, title, body }) {
  addRect(slide, pptx, {
    x, y, w, h, color: theme.surface, radius: 0.09,
    line: cardLine(theme), shadow: CARD_SHADOW
  });
  addRect(slide, pptx, { x: x + 0.2, y: y + 0.22, w: 0.34, h: 0.055, color: theme.accentOnLight });
  slide.addText(title, {
    x: x + 0.2, y: y + 0.36, w: w - 0.4, h: 0.44, fontFace: (theme && theme.font) || FONT, fontSize: 15, bold: true,
    color: theme.ink, margin: 0, valign: 'middle', fit: 'shrink'
  });
  if (!body) return;
  const bodyH = h - 0.98;
  const bodySize = fitFontSize(body, {
    width: w - 0.4, height: bodyH, fontSize: 13.5, minSize: 11, lineSpacing: 1.25
  });
  slide.addText(body, {
    x: x + 0.2, y: y + 0.84, w: w - 0.4, h: bodyH, fontFace: (theme && theme.font) || FONT, fontSize: bodySize,
    color: theme.muted, margin: 0, valign: 'top', fit: 'shrink', lineSpacingMultiple: 1.25
  });
}

function drawStepNode(slide, pptx, theme, { centerX, centerY, index }) {
  const node = 0.62;
  addBadge(slide, pptx, theme, {
    x: centerX - node / 2, y: centerY - node / 2, size: node,
    text: pad2(index + 1), fontSize: 13
  });
}

function renderSteps(pptx, theme, page, steps, ctx) {
  const slide = newSlide(pptx, theme);
  const top = addHeader(slide, pptx, theme, { title: page.title, eyebrow: ctx.eyebrow, summary: page.summary });
  const { gap, colW } = stepColumns(steps.length);
  const trackY = top + 0.58;
  const cardY = top + 1.08;
  const cardH = Math.min(1.9, 4.88 - cardY);
  const firstCenter = MARGIN_X + colW / 2;
  const lastCenter = MARGIN_X + (steps.length - 1) * (colW + gap) + colW / 2;
  addRect(slide, pptx, {
    x: firstCenter, y: trackY - 0.018, w: lastCenter - firstCenter, h: 0.036, color: theme.line
  });

  steps.forEach((step, index) => {
    const x = MARGIN_X + index * (colW + gap);
    slide.addText(step.label, {
      x, y: top, w: colW, h: 0.26, fontFace: (theme && theme.font) || FONT, fontSize: 10.5, bold: true,
      color: theme.primaryText, align: 'center', margin: 0, charSpacing: 1, fit: 'shrink'
    });
    drawStepNode(slide, pptx, theme, { centerX: x + colW / 2, centerY: trackY, index });
    drawStepCard(slide, pptx, theme, {
      x, y: cardY, w: colW, h: cardH, title: step.title, body: step.body
    });
  });

  addFooter(slide, pptx, theme, ctx);
  return slide;
}

// ============= Two-panel comparison =============

function drawComparePanel(slide, pptx, theme, panel, { x, y, h, filled }) {
  const w = 4.05;
  const pad = 0.32;
  const innerW = w - pad * 2;
  const labels = themeLabels(theme);
  // Before / after asymmetry: the left panel is a dashed, muted "today" card
  // without a shadow; the right panel is the highlighted "future" card.
  addRect(slide, pptx, {
    x, y, w, h, color: filled ? theme.primary : theme.surfaceAlt, radius: 0.1,
    line: filled ? null : { color: theme.line, width: 0.75, dashType: 'dash' },
    shadow: filled ? CARD_SHADOW : null
  });
  addRect(slide, pptx, {
    x: x + pad, y: y + 0.28, w: 0.5, h: 0.06,
    color: filled ? theme.accentOnPrimary : theme.muted
  });
  slide.addText(filled ? labels.compareAfter : labels.compareBefore, {
    x: x + pad, y: y + 0.4, w: innerW, h: 0.24, fontFace: (theme && theme.numFont) || FONT_NUM,
    fontSize: 9.5, bold: true, charSpacing: 2, color: filled ? theme.accentOnPrimary : theme.muted, margin: 0
  });
  slide.addText(panel.heading, {
    x: x + pad, y: y + 0.64, w: innerW, h: 0.52, fontFace: (theme && theme.font) || FONT, fontSize: 20, bold: true,
    color: filled ? theme.onPrimary : theme.muted, margin: 0, valign: 'middle', fit: 'shrink'
  });
  if (!panel.body) return;
  const bodyY = y + 1.24;
  const bodyH = y + h - 0.2 - bodyY;
  const bodySize = fitFontSize(panel.body, {
    width: innerW, height: bodyH, fontSize: 15, minSize: 11, lineSpacing: 1.3
  });
  slide.addText(panel.body, {
    x: x + pad, y: bodyY, w: innerW, h: bodyH, fontFace: (theme && theme.font) || FONT, fontSize: bodySize,
    color: filled ? theme.onPrimary : theme.muted, margin: 0, valign: 'top',
    fit: 'shrink', lineSpacingMultiple: 1.3
  });
}

function drawVsBadge(slide, pptx, theme, centerX, centerY) {
  addEllipse(slide, pptx, { x: centerX - 0.37, y: centerY - 0.37, w: 0.74, h: 0.74, color: theme.bg });
  addEllipse(slide, pptx, { x: centerX - 0.3, y: centerY - 0.3, w: 0.6, h: 0.6, color: theme.primary });
  slide.addText('VS', {
    x: centerX - 0.3, y: centerY - 0.3, w: 0.6, h: 0.6, fontFace: (theme && theme.numFont) || FONT_NUM, fontSize: 13,
    bold: true, color: theme.onPrimary, align: 'center', valign: 'middle', margin: 0
  });
}

function renderCompare(pptx, theme, page, panels, ctx) {
  const slide = newSlide(pptx, theme);
  const top = addHeader(slide, pptx, theme, { title: page.title, eyebrow: ctx.eyebrow, summary: page.summary });
  const panelW = 4.05;
  const panelH = 4.88 - top;
  drawComparePanel(slide, pptx, theme, panels[0], { x: MARGIN_X, y: top, h: panelH, filled: false });
  drawComparePanel(slide, pptx, theme, panels[1], { x: SLIDE_W - MARGIN_X - panelW, y: top, h: panelH, filled: true });
  drawVsBadge(slide, pptx, theme, SLIDE_W / 2, top + panelH / 2);
  addFooter(slide, pptx, theme, ctx);
  return slide;
}

module.exports = {
  renderChart,
  renderLineChart,
  renderPieChart,
  renderTable,
  renderSteps,
  renderCompare
};
