// Dispatches uploaded reference documents (Word / PDF / PPT) to the matching
// lightweight text extractor and normalises the result for the outline prompt.
const fs = require('fs');
const path = require('path');
const { extractDocx } = require('./docx-text');
const { extractPptx } = require('./pptx-text');
const { extractPdf } = require('./pdf-text');
const { normalizeExtractedText } = require('./xml-utils');

const MAX_DOCUMENT_BYTES = 60 * 1024 * 1024;
const MAX_EXTRACTED_CHARS = 150000;

const SUPPORTED_KINDS = {
  '.docx': 'Word',
  '.docm': 'Word',
  '.pptx': 'PPT',
  '.pptm': 'PPT',
  '.pdf': 'PDF'
};

function extractByExtension(ext, buf) {
  if (ext === '.docx' || ext === '.docm') return extractDocx(buf);
  if (ext === '.pptx' || ext === '.pptm') return extractPptx(buf);
  if (ext === '.pdf') return extractPdf(buf);
  if (ext === '.doc' || ext === '.ppt' || ext === '.xls' || ext === '.xlsx') {
    throw new Error(`旧版或暂不支持的格式（${ext}）：请另存为 .docx / .pptx 或导出 PDF 后再上传`);
  }
  throw new Error('仅支持 Word（.docx）、PDF（.pdf）与 PPT（.pptx）文件');
}

function extractDocumentText(filePath) {
  const target = String(filePath || '').trim();
  if (!target) throw new Error('缺少文件路径');
  let stat;
  try {
    stat = fs.statSync(target);
  } catch (err) {
    throw new Error(`无法读取文件：${path.basename(target)}`, { cause: err });
  }
  if (!stat.isFile()) throw new Error('只能上传单个文件');
  if (stat.size === 0) throw new Error('文件内容为空');
  if (stat.size > MAX_DOCUMENT_BYTES) throw new Error('文件过大（超过 60MB），请拆分后再上传');
  const ext = path.extname(target).toLowerCase();
  const buf = fs.readFileSync(target);
  let parsed;
  try {
    parsed = extractByExtension(ext, buf);
  } catch (err) {
    const kind = SUPPORTED_KINDS[ext];
    if (kind && /不是有效的 ZIP/.test(err.message || '')) {
      throw new Error(`无法解析 ${kind} 文档：文件可能已损坏或为旧版格式，请另存为 .${ext.slice(1)} 后再上传`, { cause: err });
    }
    throw err;
  }
  const text = normalizeExtractedText(parsed.text);
  if (!text) throw new Error('未从文件中解析到文本内容（可能是扫描版 PDF 或纯图片文档）');
  const clipped = text.length > MAX_EXTRACTED_CHARS;
  const finalText = clipped ? text.slice(0, MAX_EXTRACTED_CHARS) : text;
  return {
    fileName: path.basename(target),
    kind: SUPPORTED_KINDS[ext] || parsed.kind,
    text: finalText,
    chars: text.length,
    clipped,
    meta: parsed.meta || {}
  };
}

module.exports = {
  MAX_DOCUMENT_BYTES,
  MAX_EXTRACTED_CHARS,
  SUPPORTED_KINDS,
  extractDocumentText
};
