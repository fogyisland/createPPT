// Extracts plain text from PowerPoint Open XML presentations (.pptx / .pptm).
const { openZip } = require('./zip-reader');
const { decodeXmlEntities } = require('./xml-utils');

function parseRelationships(xml) {
  const map = new Map();
  const re = /<Relationship\b[^>]*>/g;
  let match;
  while ((match = re.exec(xml || ''))) {
    const tag = match[0];
    const id = (tag.match(/\bId="([^"]+)"/) || [])[1];
    const target = (tag.match(/\bTarget="([^"]+)"/) || [])[1];
    if (id && target) map.set(id, target);
  }
  return map;
}

function resolveSlideNames(zip) {
  const presentation = zip.readText('ppt/presentation.xml') || '';
  const rels = parseRelationships(zip.readText('ppt/_rels/presentation.xml.rels'));
  const ordered = [];
  const idRe = /<p:sldId\b[^>]*\br:id="([^"]+)"/g;
  let match;
  while ((match = idRe.exec(presentation))) {
    const target = rels.get(match[1]);
    if (!target) continue;
    const name = target.startsWith('/') ? target.slice(1) : `ppt/${target.replace(/^\.\//, '')}`;
    if (zip.has(name)) ordered.push(name);
  }
  if (ordered.length > 0) return ordered;
  return zip.names()
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => Number(a.match(/(\d+)\.xml$/)[1]) - Number(b.match(/(\d+)\.xml$/)[1]));
}

function slideXmlToLines(xml) {
  const lines = [];
  const paragraphRe = /<a:p(?:\s[^>]*)?>([\s\S]*?)<\/a:p>/g;
  let match;
  while ((match = paragraphRe.exec(xml))) {
    let line = '';
    const tokenRe = /<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>|<a:br\b[^>]*\/>/g;
    let token;
    while ((token = tokenRe.exec(match[1]))) {
      if (token[1] !== undefined) line += decodeXmlEntities(token[1]);
      else line += ' ';
    }
    line = line.replace(/\s+/g, ' ').trim();
    if (line) lines.push(line);
  }
  return lines;
}

function extractPptx(buf) {
  const zip = openZip(buf);
  const slideNames = resolveSlideNames(zip);
  if (slideNames.length === 0) throw new Error('PPT 文档中没有找到幻灯片正文');
  const sections = [];
  slideNames.forEach((name, index) => {
    const xml = zip.readText(name);
    if (!xml) return;
    const lines = slideXmlToLines(xml);
    if (lines.length === 0) return;
    sections.push(`【第 ${index + 1} 页】\n${lines.join('\n')}`);
  });
  return { kind: 'PPT', text: sections.join('\n\n'), meta: { slides: slideNames.length } };
}

module.exports = { extractPptx, slideXmlToLines, resolveSlideNames };
