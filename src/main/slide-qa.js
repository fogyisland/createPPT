// Deterministic pre-flight checks on the outline before the deck is rendered.
// These complement the designer's visual pass: they catch copy problems that
// no layout can repair (placeholder text, overlong titles, missing key message,
// truncated bullets, hollow pages with nothing but a title).
const { normalizeItems, isSectionTitle, isClosingTitle, isTocPage } = require('./slide-content');
const { selectContentLayout } = require('./slide-layouts');
const { estimateTextHeight } = require('./slide-kit');

const PLACEHOLDER_RE = /(TODO|TBD|lorem ipsum|待补充|待完善|此处填写|请输入|示例文本|xxx)/i;
const TITLE_LIMIT = 34;
const SUMMARY_LIMIT = 50;
const ITEM_LIMIT = 48;
const SOLO_ITEM_LIMIT = 85;
const MAX_ITEMS = 6;
const MIN_CONTENT_ITEMS = 2;
const SHORT_SINGLE_LIMIT = 12;
// How much copy one page may carry. A page that overruns it will not fit the
// layout: the bullets shrink, overflow or get truncated.
const PAGE_TEXT_LIMITS = {
  concise: 120,
  standard: 200,
  'text-heavy': 320
};
const DEFAULT_PAGE_TEXT_LIMIT = PAGE_TEXT_LIMITS.standard;

function pageTextLimit(density) {
  return PAGE_TEXT_LIMITS[density] || DEFAULT_PAGE_TEXT_LIMIT;
}

// Whether the bullets still fit their box at the smallest allowed font size.
// The layout shrinks the type until it fits, so a page that does not fit even
// at the minimum size will overflow in the exported file - worth telling the
// user before the export, not after.
const BULLET_BOX_WIDTH = 6.9;
const BULLET_MIN_SIZE = 11;
const BULLET_LINE_SPACING = 1.15;

function auditOverflow(index, items, warnings) {
  if (items.length === 0) return;
  const needed = items.reduce((sum, item) => {
    const height = estimateTextHeight(item, BULLET_MIN_SIZE, BULLET_BOX_WIDTH, BULLET_LINE_SPACING);
    return sum + Math.max(height, 0.22);
  }, 0);
  // The bullet area is roughly 3.2 inches tall; a little slack is allowed
  // because the layout also uses the room for the separators between rows.
  const available = 3.2;
  if (needed > available) {
    warnings.push(`第 ${index + 1} 页要点过多，即使缩到最小字号也放不下（约需 ${needed.toFixed(1)} 英寸，可用 ${available} 英寸），建议拆成两页或精简文字`);
  }
}

function auditSummary(page, index, title, warnings) {
  const label = `第 ${index + 1} 页`;
  const summary = String((page && page.summary) || '').trim();
  if (!summary) {
    warnings.push(`${label}缺少内容主旨（summary），标题下方的主旨框将为空`);
    return;
  }
  if (PLACEHOLDER_RE.test(summary)) {
    warnings.push(`${label}内容主旨包含占位文本，请替换为正式内容`);
  }
  if (summary.length > SUMMARY_LIMIT) {
    warnings.push(`${label}内容主旨过长（${summary.length} 字），建议精简到 45 字以内`);
  }
  if (title && summary === title) {
    warnings.push(`${label}内容主旨与标题重复，请写出核心判断而不是重复标题`);
  }
}

function auditBody(index, title, items, warnings, textLimit) {
  const label = `第 ${index + 1} 页`;
  const isSection = isSectionTitle(title);
  if (items.length > MAX_ITEMS) {
    warnings.push(`${label}要点过多（${items.length} 条），版式最多展示 ${MAX_ITEMS} 条`);
  }
  if (isSection) return;
  if (items.length === 0) {
    warnings.push(`${label}没有正文内容，将显示为空白内容页`);
    return;
  }
  if (items.length < MIN_CONTENT_ITEMS && items[0].length < SHORT_SINGLE_LIMIT) {
    warnings.push(`${label}要点过少（只有 1 条短语），请补充到 3–5 条有信息量的要点`);
  }
  const total = items.reduce((sum, item) => sum + item.length, 0);
  if (total > textLimit) {
    warnings.push(`${label}正文过长（合计 ${total} 字），超出当前密度上限 ${textLimit} 字，建议合并或精简要点`);
  }
  auditOverflow(index, items, warnings);
}

function auditPage(page, index, warnings, isContentPage = false, textLimit = DEFAULT_PAGE_TEXT_LIMIT) {
  const label = `第 ${index + 1} 页`;
  const title = String((page && page.title) || '').trim();
  const items = normalizeItems(page && page.content);
  if (isContentPage) {
    if (!title) warnings.push(`${label}缺少标题`);
    if (title.length > TITLE_LIMIT) warnings.push(`${label}标题过长（${title.length} 字），建议精简到 ${TITLE_LIMIT} 字以内`);
    auditSummary(page, index, title, warnings);
    auditBody(index, title, items, warnings, textLimit);
    if (items.length >= 2 && items.every((row) => row.includes('|') || row.includes('｜'))) {
      const cols = items[0].split(/[|｜]/).length;
      if (cols > 5 && items.every((row) => row.split(/[|｜]/).length === cols)) {
        warnings.push(`${label}表格列数过多（${cols} 列），建议控制在 5 列以内以免文字挤占`);
      }
    }
  }
  if (PLACEHOLDER_RE.test(title)) warnings.push(`${label}标题包含占位文本，请替换为正式内容`);
  items.forEach((item, itemIndex) => {
    if (PLACEHOLDER_RE.test(item)) warnings.push(`${label}第 ${itemIndex + 1} 条包含占位文本，请替换为正式内容`);
    const limit = items.length === 1 ? SOLO_ITEM_LIMIT : ITEM_LIMIT;
    if (item.length > limit) warnings.push(`${label}第 ${itemIndex + 1} 条过长（${item.length} 字），可能被缩小字号或截断`);
  });
}

// Adjacent content pages that resolve to the exact same layout read as a
// monotonous template; chapter dividers are exempt because back-to-back
// section pages are a normal deck structure.
function auditRhythm(page, index, previousLayout, warnings) {
  const items = normalizeItems(page && page.content);
  const safePage = { title: String((page && page.title) || '') };
  const layout = selectContentLayout(safePage, items, false);
  if (previousLayout && layout === previousLayout && layout !== 'section') {
    warnings.push(`第 ${index + 1} 页与上一页版式相同（${layout}），建议错开版式节奏`);
  }
  return layout;
}

function auditOutline(outline, options = {}) {
  if (!Array.isArray(outline) || outline.length === 0) return ['大纲内容为空，无法生成 PPT'];
  const textLimit = pageTextLimit(options.density);
  const warnings = [];
  let previousLayout = '';
  let previousVisual = '';
  const seenTitles = new Set();
  outline.forEach((page, index) => {
    if (!page || typeof page !== 'object') {
      warnings.push(`第 ${index + 1} 页数据格式异常`);
      return;
    }
    if (index === outline.length - 1 && outline.length > 1 && isClosingTitle(page.title)) {
      return;
    }
    const isContentPage = index >= 2 || (index === 1 && !isTocPage(page));
    auditPage(page, index, warnings, isContentPage, textLimit);
    if (isContentPage) {
      const titleKey = String(page.title || '').trim().toLowerCase();
      if (titleKey && seenTitles.has(titleKey)) {
        warnings.push(`第 ${index + 1} 页标题与前面页面重复（${page.title}），请区分各页核心结论`);
      }
      if (titleKey) seenTitles.add(titleKey);
      const visual = String(page.visual || '').trim().toLowerCase();
      if (visual && previousVisual && visual === previousVisual) {
        warnings.push(`第 ${index + 1} 页与上一页视觉母题相同（${visual}），建议错开配图意象`);
      }
      if (visual) previousVisual = visual;
      previousLayout = auditRhythm(page, index, previousLayout, warnings);
    }
  });
  return warnings;
}

module.exports = { auditOutline, pageTextLimit, PAGE_TEXT_LIMITS, PLACEHOLDER_RE };
