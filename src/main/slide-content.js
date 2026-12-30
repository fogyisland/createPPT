// Content parsing shared by the layout picker and renderers. Everything here
// is a pure string function so the AI outline stays the single source of truth
// and every decision can be unit-tested without touching pptxgenjs.
const { isTocTitle } = require('../toc-rules.js');

const METRIC_RE = /^([~约]?\d+(?:\.\d+)?\s*(?:%|％|倍|[xX]|万\+?|亿\+?|\+|项|个|年|人|家|分|秒|天|小时))(?:\s*[|｜:：·\-—]?\s*)(.+)$/;
const SECTION_RE = /^(第\s*[一二三四五六七八九十百\d]+\s*(部分|章|节)|part\s*\d+|chapter\s*\d+)/i;
const SECTION_PREFIX_RE = /^第\s*[一二三四五六七八九十百\d]+\s*(?:部分|章|节)\s*[：:·\-—]?\s*/;
const STEP_RE = /^(第[一二三四五六七八九十\d]+(?:阶段|步)|阶段[一二三四五六七八九十\d]+|步骤[一二三四五六七八九十\d]+|step\s*\d+|phase\s*\d+)\s*[：:、.\-—]?\s*/i;
const CHART_RE = /^(.+?)\s*([|｜:：])\s*([~约]?\d+(?:\.\d+)?)\s*(%|％|万|亿|个|人|次|元|倍|[xX])?$/;
const COMPARE_TITLE_RE = /对比|比较|差异|优劣|优缺点|\bvs\.?\b/i;
const FUNNEL_TITLE_RE = /漏斗|转化|funnel|金字塔|pyramid|阶梯/i;
const PIE_TITLE_RE = /占比|比例|构成|分布|份额|结构|share|mix|composition|distribution/i;
const LINE_TITLE_RE = /趋势|走势|变化|曲线|增长|trend|growth|trajectory|evolution|over time/i;
// A ring instead of a pie, and a filled area instead of a bare line: both are
// the same data, only the chart type differs.
const DOUGHNUT_TITLE_RE = /环形|环图|甜甜圈|doughnut|donut|ring/i;
const AREA_TITLE_RE = /面积|area|填充|fill(ed)?\s*area/i;
const TIMELINE_PREFIX_RE = /^(?:\d{4}\s*年?(?:\s*(?:Q[1-4]|[一二三四1-4]季度|上半年|下半年))?|\d{4}\s*[-/.]\s*\d{1,2}(?:\s*月)?|Q[1-4]|[一二三四1-4]季度|\d{1,2}\s*月(?:份)?|第[一二三四五六七八九十\d]+(?:季度|期)|初期|早期|中期|后期|近期|未来|短期|长期)$/i;
const LAYER_HINT_RE = /架构|分层|层级|体系|技术栈|stack|layer|architecture/i;
const LAYER_SUFFIX_RE = /(?:层|layer)$/i;
const SEMANTIC_PREFIX_MAX = 10;
const TABLE_SEPARATOR_RE = /\s*[|｜]\s*/;
const CN_DIGITS = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };

function parseChineseNumber(raw) {
  if (!raw) return null;
  if (raw === '十') return 10;
  if (raw.includes('十')) {
    const [tens, ones] = raw.split('十');
    const tensValue = tens ? CN_DIGITS[tens] || 0 : 1;
    return tensValue * 10 + (ones ? CN_DIGITS[ones] || 0 : 0);
  }
  return CN_DIGITS[raw] || null;
}

function sectionNumberFromTitle(title) {
  const text = String(title || '');
  const digitMatch = text.match(/(?:第\s*(\d+)\s*(?:部分|章|节)|part\s*(\d+)|chapter\s*(\d+))/i);
  if (digitMatch) return parseInt(digitMatch[1] || digitMatch[2] || digitMatch[3], 10);
  const cnMatch = text.match(/第\s*([一二三四五六七八九十]+)\s*(?:部分|章|节)/);
  return cnMatch ? parseChineseNumber(cnMatch[1]) : null;
}

function isSectionTitle(title) {
  return SECTION_RE.test(String(title || ''));
}

function stripSectionPrefix(title) {
  const raw = String(title || '').trim();
  const stripped = raw.replace(SECTION_PREFIX_RE, '').trim();
  return stripped || raw;
}

function stripListPrefix(text) {
  return text
    .replace(/^[\s]*[-–—•·●○▪■*]\s*/, '')
    .replace(/^[\s]*(?:\(\d{1,2}\)|\d{1,2}[.)、:：](?!\d)|[一二三四五六七八九十]+、)\s*/, '')
    .trim();
}

function normalizeItems(content) {
  if (!Array.isArray(content)) return [];
  return content
    .map((item) => (typeof item === 'string' ? item : (item && item.text) || ''))
    .map(stripListPrefix)
    .filter(Boolean);
}

function parseMetric(text) {
  const match = String(text || '').trim().match(METRIC_RE);
  if (!match) return null;
  return { value: match[1].replace(/\s+/g, ''), label: match[2].trim() };
}

function parseChartRow(text) {
  const match = String(text || '').trim().match(CHART_RE);
  if (!match) return null;
  const [, label, delimiter, rawValue, rawUnit] = match;
  const unit = rawUnit === '％' ? '%' : (rawUnit || '');
  // A bare number without a unit is only trusted after an explicit bar-separator,
  // which keeps ordinary "标题：2024" prose from turning into a chart.
  if (!unit && delimiter !== '|' && delimiter !== '｜') return null;
  const value = parseFloat(rawValue.replace(/^[~约]/, ''));
  if (!Number.isFinite(value) || value < 0) return null;
  if (!unit && value >= 1900 && value <= 2100) return null;
  return { label: label.trim(), value, unit };
}

function parseChartSeries(items) {
  if (!Array.isArray(items) || items.length < 3 || items.length > 6) return null;
  const rows = items.map(parseChartRow);
  if (rows.some((row) => !row)) return null;
  const unit = rows[0].unit;
  if (!rows.every((row) => row.unit === unit)) return null;
  const values = rows.map((row) => row.value);
  const maxValue = Math.max(...values);
  if (!(maxValue > 0)) return null;
  const minValue = Math.min(...values);
  const total = values.reduce((sum, value) => sum + value, 0);
  return {
    labels: rows.map((row) => row.label),
    values,
    unit,
    maxIndex: values.indexOf(maxValue),
    minIndex: values.indexOf(minValue),
    maxValue,
    minValue,
    average: total / values.length,
    total
  };
}

// Chooses the chart variant from the page title once a numeric series exists:
// "占比/构成" titles get a pie, "趋势/增长" titles get a line, everything else
// keeps the horizontal bar chart. The ring and the filled area are the same
// data with another chart type.
function detectChartKind(title) {
  const text = String(title || '');
  if (DOUGHNUT_TITLE_RE.test(text)) return 'doughnut';
  if (PIE_TITLE_RE.test(text)) return 'pie';
  if (AREA_TITLE_RE.test(text)) return 'area';
  if (LINE_TITLE_RE.test(text)) return 'line';
  return 'bar';
}

// The display width of a cell: a CJK character takes two columns, a Latin
// character one. It is what decides how much room a table column needs.
function displayWidth(text) {
  let width = 0;
  for (const ch of String(text ?? '')) {
    const code = ch.codePointAt(0) || 0;
    width += code >= 0x2E80 ? 2 : 1;
  }
  return width;
}

// The share of the table width each column gets. The columns used to share the
// width evenly, so a short label and a long description got the same box and
// the description was squeezed into many lines. The width now follows the
// content, with a floor so a narrow column stays readable.
const TABLE_MIN_COLUMN_SHARE = 12;

function tableColumnShares(header, rows, columns) {
  const weights = [];
  for (let column = 0; column < columns; column += 1) {
    let longest = displayWidth(header[column]);
    for (const row of rows) {
      const width = displayWidth(row[column]);
      if (width > longest) longest = width;
    }
    weights.push(Math.max(longest, 1));
  }
  const total = weights.reduce((sum, value) => sum + value, 0) || 1;
  const floor = TABLE_MIN_COLUMN_SHARE;
  const shares = weights.map((value) => Math.max((value / total) * 100, floor));
  const sum = shares.reduce((acc, value) => acc + value, 0);
  // The shares have to add up to 100, so the excess is taken from the widest
  // column.
  const excess = sum - 100;
  if (excess > 0) {
    const widest = shares.indexOf(Math.max(...shares));
    shares[widest] = Math.max(shares[widest] - excess, 4);
  }
  return shares.map((value) => Number(value.toFixed(2)));
}

// Table rows are pipe-separated cells: the first row is the header. Every row
// must have the same 2–5 column count, with 1–6 data rows beneath the header.
function parseTable(items) {
  if (!Array.isArray(items) || items.length < 2 || items.length > 7) return null;
  const rows = items.map((item) => String(item || '').split(TABLE_SEPARATOR_RE).map((cell) => cell.trim()));
  const columns = rows[0].length;
  if (columns < 2 || columns > 5) return null;
  if (rows.some((row) => row.length !== columns)) return null;
  if (rows.some((row) => row.some((cell) => !cell))) return null;
  return {
    header: rows[0],
    rows: rows.slice(1),
    columns,
    colWidths: tableColumnShares(rows[0], rows.slice(1), columns)
  };
}

function splitStep(text) {
  const raw = String(text || '').trim();
  const match = raw.match(STEP_RE);
  if (!match) return null;
  const label = match[0].replace(/[：:、.\-—\s]+$/, '').trim();
  const rest = raw.slice(match[0].length).trim();
  if (!rest) return null;
  const head = rest.match(/^([^：:|｜]{1,14})[：:|｜]\s*(.+)$/);
  if (head && head[1].trim()) return { label, title: head[1].trim(), body: head[2].trim() };
  return { label, title: label, body: rest };
}

function parseSteps(items) {
  if (!Array.isArray(items) || items.length < 3 || items.length > 5) return null;
  const steps = items.map(splitStep);
  return steps.some((step) => !step) ? null : steps;
}

function splitCompareItem(text) {
  const raw = String(text || '').trim();
  const separator = raw.search(/[：:]/);
  if (separator <= 0) return { heading: '', body: raw, hasHeading: false };
  const heading = raw.slice(0, separator).trim();
  return { heading, body: raw.slice(separator + 1).trim(), hasHeading: Boolean(heading) };
}

// Micro-typography: "环境割裂：仅支持单一系统" renders the lead-in label bold
// and the explanation in regular weight. Shared by the PPTX renderers and the
// live preview (through the slide descriptor) so both split identically.
const POINT_PREFIX_MAX = 14;

function splitPointPrefix(text) {
  const raw = String(text || '').trim();
  const fallback = { prefix: '', separator: '', detail: raw, hasPrefix: false };
  if (!raw || /^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) return fallback;
  const separatorIndex = raw.search(/[：:]/);
  if (separatorIndex <= 0) return fallback;
  const prefix = raw.slice(0, separatorIndex).trim();
  const detail = raw.slice(separatorIndex + 1).trim();
  if (!prefix || !detail || prefix.length > POINT_PREFIX_MAX) return fallback;
  if (/^\d+$/.test(prefix) || /[，,。；;、]/.test(prefix)) return fallback;
  return { prefix, separator: raw[separatorIndex], detail, hasPrefix: true };
}

function parseCompare(page, items, labels = null) {
  if (!Array.isArray(items) || items.length !== 2) return null;
  const panels = items.map(splitCompareItem);
  const hasHeadings = panels.every((panel) => panel.hasHeading && panel.heading.length <= 12);
  const titleKeyword = COMPARE_TITLE_RE.test(String((page && page.title) || ''));
  if (!hasHeadings && !titleKeyword) return null;
  const fallbackNames = [labels && labels.compareA, labels && labels.compareB];
  return panels.map((panel, index) => ({
    heading: panel.heading || fallbackNames[index] || (index === 0 ? '方案 A' : '方案 B'),
    body: panel.body
  }));
}

// Semantic layouts (timeline / layer stack / asymmetric bento / funnel) all
// read the same "label：detail" point format, so they share one parser shape.
function parseTimeline(items) {
  if (!Array.isArray(items) || items.length < 2 || items.length > 5) return null;
  const points = items.map(splitPointPrefix);
  if (points.some((point) => !point.hasPrefix || !TIMELINE_PREFIX_RE.test(point.prefix))) return null;
  return points.map((point, index) => ({
    label: point.prefix,
    body: point.detail,
    text: String(items[index] || '')
  }));
}

function parseLayerStack(page, items) {
  if (!Array.isArray(items) || items.length < 2 || items.length > 5) return null;
  const points = items.map(splitPointPrefix);
  if (points.some((point) => !point.hasPrefix || point.prefix.length > SEMANTIC_PREFIX_MAX)) return null;
  const titleHint = LAYER_HINT_RE.test(String((page && page.title) || ''));
  const suffixHint = points.every((point) => LAYER_SUFFIX_RE.test(point.prefix));
  if (!titleHint && !suffixHint) return null;
  return points.map((point, index) => ({
    label: point.prefix,
    body: point.detail,
    text: String(items[index] || '')
  }));
}

function parseBento(items) {
  if (!Array.isArray(items) || items.length < 4 || items.length > 5) return null;
  const points = items.map(splitPointPrefix);
  const isValid = points.every((point) => point.hasPrefix
    && point.prefix.length <= SEMANTIC_PREFIX_MAX && point.detail.length >= 2);
  if (!isValid) return null;
  return points.map((point, index) => ({ ...point, text: String(items[index] || '') }));
}

function parseFunnel(page, items) {
  if (!FUNNEL_TITLE_RE.test(String((page && page.title) || ''))) return null;
  const series = parseChartSeries(items);
  if (!series || series.values.length < 3) return null;
  const values = series.values;
  const descending = values.every((value, index) => index === 0 || value <= values[index - 1] + 1e-9);
  const ascending = values.every((value, index) => index === 0 || value >= values[index - 1] - 1e-9);
  if (!descending && !ascending) return null;
  return { ...series, variant: descending ? 'funnel' : 'pyramid' };
}

function buildTocEntries(outline) {
  const pages = Array.isArray(outline) ? outline.slice(2) : [];
  const sections = pages.filter((page) => isSectionTitle(page && page.title));
  const useSections = sections.length >= 2;
  const source = useSections ? sections : pages;
  return source.slice(0, 8).map((page, index) => ({
    index: index + 1,
    title: useSections
      ? stripSectionPrefix(page.title)
      : (String((page && page.title) || '').trim() || `第 ${index + 1} 部分`)
  }));
}

const FALLBACK_NOTES = {
  tocIntro: '本次分享包含以下内容：',
  closing: '结尾页：感谢聆听，欢迎交流与提问。'
};

function isClosingTitle(title) {
  const text = String(title || '').trim();
  return /^(?:thanks|thank\s+you|致谢|结束页|感谢聆听)[!！。.\s]*$/i.test(text);
}

function isTocPage(page) {
  if (!page || typeof page !== 'object') return false;
  return isTocTitle(page.title);
}

function buildFallbackNotes(page, kind, labels = null) {
  const title = String((page && page.title) || '').trim();
  const items = normalizeItems(page && page.content);
  if (kind === 'cover') return [title, items[0]].filter(Boolean).join('\n');
  if (kind === 'toc') {
    const lines = items.map((item, index) => `${index + 1}. ${item}`);
    return [(labels && labels.notesTocIntro) || FALLBACK_NOTES.tocIntro, ...lines].join('\n');
  }
  if (kind === 'closing') return (labels && labels.notesClosing) || FALLBACK_NOTES.closing;
  return [title, ...items.map((item, index) => `${index + 1}. ${item}`)].filter(Boolean).join('\n');
}

module.exports = {
  sectionNumberFromTitle,
  isSectionTitle,
  isClosingTitle,
  isTocPage,
  stripSectionPrefix,
  normalizeItems,
  parseMetric,
  parseChartRow,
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
  buildTocEntries,
  buildFallbackNotes
};
