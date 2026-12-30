// Normalises the AI outline into the exact plan shape the renderer, the
// builder and the QA audit expect. The model may drift (strings instead of
// arrays, missing notes, unknown fields, control characters, wrong page
// numbers, nested point objects), so every response passes through this
// deterministic coercion before it is treated as a valid "plan".
const { normalizeMotif } = require('./visual-art');
const { normalizeDiagramSpec } = require('./diagram-engine');

const MAX_PAGES = 40;
const MAX_TITLE_LENGTH = 60;
const MAX_SUMMARY_LENGTH = 100;
const MAX_ITEM_LENGTH = 140;
const MAX_NOTES_LENGTH = 400;
// Control characters that are illegal in XML and break PowerPoint files.
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

const SUMMARY_KEYS = [
  'summary', 'keyMessage', 'key_message', 'coreMessage', 'mainIdea', 'keyIdea',
  'thesis', 'gist', 'takeaway', 'message', 'essence', 'mainPoint', 'subtitle'
];
const CONTENT_KEYS = [
  'content', 'points', 'bullets', 'keyPoints', 'key_points', 'items', 'details', 'descriptions', 'body'
];
const ITEM_HEADING_KEYS = ['heading', 'title', 'name', 'label', 'point', 'keyPoint', 'key_point', 'topic'];
const ITEM_BODY_KEYS = ['description', 'detail', 'desc', 'content', 'text', 'explanation', 'note', 'value'];
const ITEM_TEXT_KEYS = [
  'text', 'label', 'value', 'content', 'description', 'detail', 'desc', 'body',
  'note', 'point', 'keyPoint', 'key_point', 'title', 'name'
];

function sanitizeText(value, maxLength = 200) {
  const text = String(value ?? '')
    .replace(CONTROL_CHARS_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength).trim();
}

function firstText(item, keys) {
  for (const key of keys) {
    const value = item[key];
    if (value == null || typeof value === 'object') continue;
    const text = String(value).trim();
    if (text) return text;
  }
  return '';
}

function normalizeItem(item) {
  if (item == null) return '';
  if (typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean') {
    return sanitizeText(item, MAX_ITEM_LENGTH);
  }
  if (typeof item !== 'object') return '';
  const rawValue = item.value;
  const rawLabel = item.label;
  if (rawValue != null && rawLabel != null && String(rawValue).trim() !== String(rawLabel).trim()) {
    return sanitizeText(`${rawValue}|${rawLabel}`, MAX_ITEM_LENGTH);
  }
  const heading = firstText(item, ITEM_HEADING_KEYS);
  const body = firstText(item, ITEM_BODY_KEYS);
  if (heading && body && heading !== body) {
    return sanitizeText(`${heading}：${body}`, MAX_ITEM_LENGTH);
  }
  return sanitizeText(heading || body || firstText(item, ITEM_TEXT_KEYS), MAX_ITEM_LENGTH);
}

function extractItems(value, label, repairs) {
  if (Array.isArray(value)) {
    return value.map((item) => normalizeItem(item)).filter(Boolean);
  }
  if (typeof value === 'string' && value.trim()) {
    repairs.push(`${label}的 content 由字符串转换为要点列表`);
    return value.split(/\r?\n/).map((line) => normalizeItem(line)).filter(Boolean);
  }
  if (value && typeof value === 'object') {
    repairs.push(`${label}的 content 由对象转换为要点列表`);
    const text = normalizeItem(value);
    return text ? [text] : [];
  }
  return [];
}

function pickContent(page) {
  let fallback = [];
  for (const key of CONTENT_KEYS) {
    const value = page[key];
    if (value == null) continue;
    const isEmpty = (Array.isArray(value) && value.length === 0)
      || (typeof value === 'string' && !value.trim());
    if (!isEmpty) return value;
    fallback = value;
  }
  return fallback;
}

function textFromValue(value) {
  if (value == null) return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value).trim();
  }
  if (Array.isArray(value)) return value.map(textFromValue).filter(Boolean).join(' ');
  if (typeof value === 'object') {
    return textFromValue(value.text ?? value.content ?? value.summary ?? value.value ?? '');
  }
  return '';
}

function pickSummary(page) {
  for (const key of SUMMARY_KEYS) {
    const text = textFromValue(page[key]);
    if (text) return text;
  }
  return '';
}

function normalizeNotes(value) {
  if (Array.isArray(value)) return sanitizeText(value.join(' '), MAX_NOTES_LENGTH);
  return sanitizeText(value ?? '', MAX_NOTES_LENGTH);
}

function normalizePage(raw, index, repairs) {
  const label = `第 ${index + 1} 页`;
  const page = raw && typeof raw === 'object' ? raw : {};
  if (!raw || typeof raw !== 'object') {
    repairs.push(`${label}数据格式异常，已补齐为空页面`);
  }
  const rawTitle = page.title ?? '';
  const title = sanitizeText(rawTitle, MAX_TITLE_LENGTH);
  if (String(rawTitle).trim().length > MAX_TITLE_LENGTH) {
    repairs.push(`${label}标题超过 ${MAX_TITLE_LENGTH} 字，已截断`);
  }
  const summary = sanitizeText(pickSummary(page), MAX_SUMMARY_LENGTH);
  const content = extractItems(pickContent(page), label, repairs);
  const notes = normalizeNotes(page.notes);
  const rawMotif = page.visual ?? page.motif ?? '';
  const visual = normalizeMotif(rawMotif);
  if (String(rawMotif).trim() && !visual) {
    repairs.push(`${label}的视觉母题「${sanitizeText(rawMotif, 20)}」无效，已改为按内容自动匹配`);
  }
  const pageObj = { page: index + 1, title, summary, content, notes, visual };
  const rawDiagram = page.diagram
    || (page.mermaid ? { kind: 'mermaid', code: page.mermaid } : null)
    || (page.infographic ? { kind: 'infographic', syntax: page.infographic } : null);
  const diagram = normalizeDiagramSpec(rawDiagram);
  if (diagram) pageObj.diagram = diagram;
  return pageObj;
}

function pickSourceOutline(raw) {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === 'object' && Array.isArray(raw.outline)) return raw.outline;
  return null;
}

function normalizeOutlinePlan(raw, { pages, topic } = {}) {
  const repairs = [];
  let list = pickSourceOutline(raw);
  if (!list) {
    return { content: null, repairs: ['AI 返回的内容缺少 outline 数组'] };
  }
  if (list.length > MAX_PAGES) {
    repairs.push(`大纲超过 ${MAX_PAGES} 页上限，已截断超出部分`);
    list = list.slice(0, MAX_PAGES);
  }
  const outline = list.map((page, index) => normalizePage(page, index, repairs));
  if (outline[0] && !outline[0].title) outline[0].title = sanitizeText(topic, 80) || '封面';
  const sourceTitle = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw.title : '';
  const title = sanitizeText(sourceTitle, 80) || sanitizeText(topic, 80) || '未命名演示';
  if (Number.isFinite(pages) && pages > 0 && outline.length !== pages) {
    repairs.push(`AI 返回 ${outline.length} 页，与请求的 ${pages} 页不一致`);
  }
  return { content: { title, outline }, repairs };
}

module.exports = {
  MAX_PAGES,
  sanitizeText,
  normalizeItem,
  normalizePage,
  normalizeOutlinePlan
};
