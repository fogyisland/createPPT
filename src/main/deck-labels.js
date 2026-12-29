// Deck language + UI labels for the generated slides (PPTX text and preview).
// Labels are plain strings/templates so the descriptor can cross the IPC
// boundary unchanged; callers substitute {placeholders} with formatLabel().
const LANGUAGES = [
  { id: 'auto', name: '跟随主题' },
  { id: 'zh', name: '简体中文' },
  { id: 'en', name: 'English' }
];

const ZH_LABELS = {
  code: 'zh',
  tocTitle: '目录',
  tocEmpty: '暂无目录内容',
  tocFallback: '第 {n} 部分',
  summaryLabel: '内容主旨',
  chartUnit: '单位：{unit}',
  chartDefaultUnit: '数值',
  insightKicker: 'KEY INSIGHT',
  insightMax: '{label} · 最高',
  insightAverage: '平均值',
  insightLowest: '最低值',
  insightFoot: '极差 {range} · 共 {count} 项',
  compareA: '方案 A',
  compareB: '方案 B',
  compareBefore: '痛点 · 现状',
  compareAfter: '方案 · 收益',
  closingTitle: 'Thanks',
  closingSubtitle: '感谢聆听，欢迎交流与提问',
  untitled: '（未填写标题）',
  emptyContent: '（本页暂无正文内容）',
  imagePending: '尚未生成配图',
  coverAlt: '封面配图',
  imageAlt: '配图',
  defaultDeckTitle: '演示文稿',
  notesTocIntro: '本次分享包含以下内容：',
  notesClosing: '结尾页：感谢聆听，欢迎交流与提问。',
  pieCenter: '总计',
  tableHeadPrefix: '',
  lineTrend: '趋势',
  pieShareLabel: '占比'
};

const EN_LABELS = {
  code: 'en',
  tocTitle: 'Contents',
  tocEmpty: 'No sections yet',
  tocFallback: 'Part {n}',
  summaryLabel: 'Key message',
  chartUnit: 'Unit: {unit}',
  chartDefaultUnit: 'Value',
  insightKicker: 'KEY INSIGHT',
  insightMax: '{label} · Peak',
  insightAverage: 'Average',
  insightLowest: 'Lowest',
  insightFoot: 'Range {range} · {count} items',
  compareA: 'Option A',
  compareB: 'Option B',
  compareBefore: 'Pain point · Today',
  compareAfter: 'Solution · Gains',
  closingTitle: 'Thanks',
  closingSubtitle: 'Thank you for listening — questions are welcome',
  untitled: '(Untitled)',
  emptyContent: '(No content on this slide)',
  imagePending: 'No illustration yet',
  coverAlt: 'Cover illustration',
  imageAlt: 'Illustration',
  defaultDeckTitle: 'Presentation',
  notesTocIntro: 'This presentation covers:',
  notesClosing: 'Closing slide: thank you for listening.',
  pieCenter: 'Total',
  tableHeadPrefix: '',
  lineTrend: 'Trend',
  pieShareLabel: 'Share'
};

const CJK_RE = /[\u3400-\u9fff\uf900-\ufaff]/;

function normalizeLanguage(value) {
  const raw = String(value || '').trim().toLowerCase();
  if (!raw || raw === 'auto') return 'auto';
  if (raw === 'zh' || raw.startsWith('zh-') || raw === 'cn' || raw === 'chinese') return 'zh';
  if (raw === 'en' || raw.startsWith('en-') || raw === 'english') return 'en';
  return 'auto';
}

function detectLanguage(sampleText) {
  return CJK_RE.test(String(sampleText || '')) ? 'zh' : 'en';
}

// 'auto' follows the topic (CJK -> Chinese, otherwise English); explicit
// choices always win so users can force either language.
function resolveLanguage(language, sampleText) {
  const normalized = normalizeLanguage(language);
  if (normalized !== 'auto') return normalized;
  return detectLanguage(sampleText);
}

function getDeckLabels(language, sampleText) {
  const code = resolveLanguage(language, sampleText);
  return { ...(code === 'en' ? EN_LABELS : ZH_LABELS) };
}

function formatLabel(template, vars = {}) {
  return String(template || '').replace(/\{(\w+)\}/g, (match, key) => {
    const value = vars[key];
    return value === undefined || value === null ? '' : String(value);
  });
}

function themeLabels(theme) {
  if (theme && theme.labels && typeof theme.labels === 'object') return theme.labels;
  return ZH_LABELS;
}

function describeLanguage(language, sampleText) {
  const code = resolveLanguage(language, sampleText);
  if (code === 'en') {
    return {
      code,
      promptLine: '全文使用英文（English）撰写：title、summary、content、notes 与页面标题都必须是英文；品牌名、专有名词可保留原文。'
    };
  }
  return {
    code,
    promptLine: '全文使用简体中文撰写：title、summary、content 与 notes 均为中文（专有名词、缩写可保留英文）。'
  };
}

module.exports = {
  LANGUAGES,
  ZH_LABELS,
  EN_LABELS,
  normalizeLanguage,
  detectLanguage,
  resolveLanguage,
  getDeckLabels,
  formatLabel,
  themeLabels,
  describeLanguage
};
