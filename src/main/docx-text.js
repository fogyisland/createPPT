// Extracts plain text from Word Open XML documents (.docx / .docm).
const { openZip } = require('./zip-reader');
const { decodeXmlEntities } = require('./xml-utils');

const RUN_RE = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\b[^>]*\/>|<w:br\b[^>]*\/>/g;

function paragraphXmlToText(xml) {
  let line = '';
  let match;
  RUN_RE.lastIndex = 0;
  while ((match = RUN_RE.exec(xml))) {
    if (match[1] !== undefined) line += decodeXmlEntities(match[1]);
    else if (match[0].startsWith('<w:tab')) line += '\t';
    else line += '\n';
  }
  return line.replace(/[ \t]+/g, ' ').trim();
}

function extractDocx(buf) {
  const zip = openZip(buf);
  const xml = zip.readText('word/document.xml');
  if (!xml) throw new Error('Word 文档缺少正文（word/document.xml）');
  const lines = [];
  const paragraphRe = /<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g;
  let match;
  while ((match = paragraphRe.exec(xml))) {
    const text = paragraphXmlToText(match[1]);
    if (text) lines.push(text);
  }
  return { kind: 'Word', text: lines.join('\n'), meta: { paragraphs: lines.length } };
}

module.exports = { extractDocx, paragraphXmlToText };
