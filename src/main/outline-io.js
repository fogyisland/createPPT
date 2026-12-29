// Outline import / export in JSON and Markdown. Round-trips the editable
// outline (title, summary, content bullets, notes, visual motif) without any
// third-party Markdown parser; the format is deliberately small and forgiving.
const fs = require('fs');
const JSON_EXTENSIONS = ['.json'];
const MARKDOWN_EXTENSIONS = ['.md', '.markdown'];

function cleanLine(value) {
  // eslint-disable-next-line no-control-regex
  return String(value ?? '').replace(/\r\n/g, '\n').replace(/\u0000/g, '').trim();
}

function normalizePageForExport(page) {
  const safe = page && typeof page === 'object' ? page : {};
  return {
    title: cleanLine(safe.title),
    summary: cleanLine(safe.summary),
    content: (Array.isArray(safe.content) ? safe.content : [])
      .map((item) => (typeof item === 'string' ? item : (item && item.text) || ''))
      .map((item) => cleanLine(item))
      .filter(Boolean),
    notes: cleanLine(safe.notes),
    visual: cleanLine(safe.visual)
  };
}

function toJson(content) {
  const safe = content && typeof content === 'object' ? content : {};
  const title = cleanLine(safe.title) || '未命名演示';
  const outline = (Array.isArray(safe.outline) ? safe.outline : []).map((page, index) => ({
    page: index + 1,
    ...normalizePageForExport(page)
  }));
  return `${JSON.stringify({ title, outline }, null, 2)}\n`;
}

function toMarkdown(content) {
  const safe = content && typeof content === 'object' ? content : {};
  const title = cleanLine(safe.title) || '未命名演示';
  const outline = Array.isArray(safe.outline) ? safe.outline : [];
  const blocks = [`# ${title}`];
  outline.forEach((rawPage, index) => {
    const page = normalizePageForExport(rawPage);
    const lines = [`## ${page.title || `第 ${index + 1} 页`}`];
    if (page.summary) lines.push(`> 主旨：${page.summary}`);
    page.content.forEach((item) => lines.push(`- ${item}`));
    if (page.notes) {
      if (lines.length > 1) lines.push('');
      lines.push(`> 备注：${page.notes}`);
    }
    if (page.visual) lines.push(`<!-- visual: ${page.visual} -->`);
    blocks.push(lines.join('\n'));
  });
  return `${blocks.join('\n\n')}\n`;
}

function fromJson(text) {
  let parsed;
  try {
    parsed = JSON.parse(String(text || '').replace(/^\uFEFF/, ''));
  } catch (err) {
    throw new Error(`JSON 解析失败：${err.message}`, { cause: err });
  }
  const outline = Array.isArray(parsed) ? parsed : parsed && Array.isArray(parsed.outline) ? parsed.outline : null;
  if (!outline) throw new Error('JSON 中缺少 outline 数组');
  const title = Array.isArray(parsed) ? '' : cleanLine(parsed.title);
  return { title, outline };
}

function parseDirective(line, prefix) {
  const trimmed = line.replace(/^>\s?/, '').replace(/^\*\*|\*\*$/g, '');
  return trimmed.startsWith(prefix) ? trimmed.slice(prefix.length).trim() : '';
}

function createPageFromHeading(title) {
  return { title: cleanLine(title), summary: '', content: [], notes: '', visual: '' };
}

// Markdown accepted: "# 标题" = deck title, "## 标题" = page, "> 主旨：..." /
// "> ..." = summary, "- item" / "* item" / "1. item" = bullet, "> 备注：..."
// = speaker notes, "<!-- visual: motif -->" = motif id.
function fromMarkdown(text) {
  const lines = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').split('\n');
  let deckTitle = '';
  const pages = [];
  let current = null;
  for (const raw of lines) {
    const line = raw.trimEnd();
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (/^#\s+/.test(trimmed) && !/^##\s+/.test(trimmed)) {
      if (!current && !deckTitle) deckTitle = cleanLine(trimmed.replace(/^#\s+/, ''));
      continue;
    }
    if (/^##\s+/.test(trimmed)) {
      current = createPageFromHeading(trimmed.replace(/^##\s+/, ''));
      pages.push(current);
      continue;
    }
    if (!current) continue;
    const visualMatch = trimmed.match(/^<!--\s*visual:\s*([a-z0-9_-]+)\s*-->$/i);
    if (visualMatch) {
      current.visual = visualMatch[1].toLowerCase();
      continue;
    }
    if (/^>/.test(trimmed)) {
      const notes = parseDirective(trimmed, '备注：') || parseDirective(trimmed, '备注:');
      if (notes) {
        current.notes = current.notes ? `${current.notes}\n${notes}` : notes;
        continue;
      }
      const summary = parseDirective(trimmed, '主旨：') || parseDirective(trimmed, '主旨:')
        || trimmed.replace(/^>\s?/, '').trim();
      if (summary) current.summary = current.summary ? `${current.summary} ${summary}` : summary;
      continue;
    }
    const bullet = trimmed.match(/^(?:[-*•]|\d{1,2}[.)、])\s+(.+)$/);
    if (bullet) {
      current.content.push(cleanLine(bullet[1]));
      continue;
    }
    if (current.content.length > 0) {
      current.content[current.content.length - 1] = `${current.content[current.content.length - 1]} ${cleanLine(trimmed)}`.trim();
    } else {
      current.content.push(cleanLine(trimmed));
    }
  }
  const outline = pages.filter((page) => page.title || page.content.length > 0);
  if (outline.length === 0) throw new Error('Markdown 中未找到页面（需要以 "## 标题" 开头）');
  return { title: deckTitle, outline };
}

function detectFormat(filePath) {
  const lower = String(filePath || '').toLowerCase();
  if (MARKDOWN_EXTENSIONS.some((ext) => lower.endsWith(ext))) return 'md';
  if (JSON_EXTENSIONS.some((ext) => lower.endsWith(ext))) return 'json';
  return '';
}

function parseOutlineFile(filePath, text) {
  const format = detectFormat(filePath) || (/^\s*[[{]/.test(String(text || '')) ? 'json' : 'md');
  return format === 'json' ? fromJson(text) : fromMarkdown(text);
}

function writeOutlineFile(filePath, format, content) {
  const text = format === 'md' ? toMarkdown(content) : toJson(content);
  fs.writeFileSync(filePath, text, 'utf8');
  return text.length;
}

module.exports = {
  toJson,
  toMarkdown,
  fromJson,
  fromMarkdown,
  detectFormat,
  parseOutlineFile,
  writeOutlineFile
};
