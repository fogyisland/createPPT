// Industry deck templates and .pptx theme extraction. A template is just a
// preseted trio (palette theme, content direction, suggested page count) so the
// renderer can apply it with the existing controls; extracting a palette from
// an uploaded .pptx reuses the project's own ZIP reader, no extra dependency.
const fs = require('fs');
const path = require('path');
const { openZip } = require('./zip-reader');
const { isValidHexColor, normalizeHexColor } = require('./themes');

const MAX_PPTX_BYTES = 60 * 1024 * 1024;

const TEMPLATES = [
  {
    id: 'consulting',
    name: '战略咨询汇报',
    description: '企业蓝配色，面向决策层，结论先行、数据支撑，约 12 页。',
    themeId: 'corporate',
    direction: 'executive',
    pages: 12
  },
  {
    id: 'review',
    name: '经营复盘述职',
    description: '翡翠绿配色，目标—结果—归因—改进结构，约 10 页。',
    themeId: 'emerald',
    direction: 'review',
    pages: 10
  },
  {
    id: 'training',
    name: '课程培训课件',
    description: '海洋蓝配色，由浅入深、步骤示范，适合教学培训，约 14 页。',
    themeId: 'ocean',
    direction: 'training',
    pages: 14
  },
  {
    id: 'pitch',
    name: '融资路演',
    description: '午夜蓝配色，痛点—方案—市场—进展—诉求，约 10 页。',
    themeId: 'midnight',
    direction: 'pitch',
    pages: 10
  },
  {
    id: 'launch',
    name: '产品发布',
    description: '日落橙配色，面向用户与媒体，突出亮点与场景，约 8 页。',
    themeId: 'sunset',
    direction: 'launch',
    pages: 8
  },
  {
    id: 'academic',
    name: '学术答辩汇报',
    description: '北欧灰配色，背景—方法—结果—讨论—结论，约 14 页。',
    themeId: 'nordic',
    direction: 'academic',
    pages: 14
  }
];

function listTemplates() {
  return TEMPLATES.map((template) => ({ ...template }));
}

function getTemplate(id) {
  const key = String(id || '').trim();
  return TEMPLATES.find((template) => template.id === key) || null;
}

// --- .pptx theme extraction -------------------------------------------------

function schemeBlock(xml, tag) {
  const match = String(xml || '').match(new RegExp(`<a:${tag}\\b[^>]*>([\\s\\S]*?)</a:${tag}>`));
  return match ? match[1] : '';
}

function colorFromBlock(block) {
  const srgb = block.match(/<a:srgbClr\b[^>]*\bval="([0-9A-Fa-f]{6})"/);
  if (srgb) return srgb[1].toUpperCase();
  const sys = block.match(/<a:sysClr\b[^>]*\blastClr="([0-9A-Fa-f]{6})"/);
  return sys ? sys[1].toUpperCase() : '';
}

function colorSchemeToken(xml, tag) {
  return colorFromBlock(schemeBlock(xml, tag));
}

function latinTypeface(xml, faceSet) {
  const block = schemeBlock(xml, faceSet);
  if (!block) return '';
  const latin = block.match(/<a:latin\b[^>]*\btypeface="([^"]+)"/);
  if (!latin) return '';
  const name = latin[1].trim();
  if (!name || /^[\s+]*$/.test(name)) return '';
  return name;
}

// Parses ppt/theme/theme1.xml into palette overrides accepted by
// createCustomTheme(): accent1 -> primary, accent2 -> secondary, accent3 ->
// accent, lt1 -> background, dk1 -> text and the minor latin font.
function parseThemeXml(xml) {
  const primary = colorSchemeToken(xml, 'accent1');
  if (!isValidHexColor(primary)) {
    throw new Error('未在该 .pptx 中找到主题配色（theme1.xml 缺少 accent1）');
  }
  const secondary = colorSchemeToken(xml, 'accent2');
  const accent = colorSchemeToken(xml, 'accent3');
  const bg = colorSchemeToken(xml, 'lt1');
  const text = colorSchemeToken(xml, 'dk1');
  const font = latinTypeface(xml, 'minorFont') || latinTypeface(xml, 'majorFont');
  const palette = { primary: normalizeHexColor(primary) };
  if (isValidHexColor(secondary)) palette.secondary = normalizeHexColor(secondary);
  if (isValidHexColor(accent)) palette.accent = normalizeHexColor(accent);
  if (isValidHexColor(bg)) palette.bg = normalizeHexColor(bg);
  if (isValidHexColor(text)) palette.text = normalizeHexColor(text);
  if (font) palette.font = font;
  return palette;
}

function findThemeEntry(zip) {
  const direct = 'ppt/theme/theme1.xml';
  if (zip.has(direct)) return direct;
  const names = zip.names().filter((name) => /^ppt\/theme\/theme\d+\.xml$/.test(name)).sort();
  return names[0] || '';
}

function extractThemeFromBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) throw new Error('文件内容为空');
  if (buffer.length > MAX_PPTX_BYTES) throw new Error('文件过大（超过 60MB）');
  const zip = openZip(buffer);
  const entry = findThemeEntry(zip);
  if (!entry) throw new Error('该文件不是有效的 .pptx：缺少主题定义（ppt/theme/theme1.xml）');
  const xml = zip.readText(entry);
  return parseThemeXml(xml);
}

function extractThemeFromPptx(filePath) {
  const target = String(filePath || '').trim();
  if (!target) throw new Error('缺少文件路径');
  if (path.extname(target).toLowerCase() !== '.pptx') throw new Error('仅支持 .pptx 文件提取主题');
  let stat;
  try {
    stat = fs.statSync(target);
  } catch (err) {
    throw new Error(`无法读取文件：${path.basename(target)}`, { cause: err });
  }
  if (!stat.isFile()) throw new Error('只能上传单个 .pptx 文件');
  if (stat.size > MAX_PPTX_BYTES) throw new Error('文件过大（超过 60MB）');
  return extractThemeFromBuffer(fs.readFileSync(target));
}

module.exports = {
  TEMPLATES,
  MAX_PPTX_BYTES,
  listTemplates,
  getTemplate,
  parseThemeXml,
  extractThemeFromBuffer,
  extractThemeFromPptx
};
