// Lightweight PDF text extractor (no third-party dependency).
// Scans indirect objects, expands object streams, walks the page tree, resolves
// ToUnicode CMaps per font and interprets the text-showing operators of each
// page content stream. Works for text-based PDFs; scanned PDFs need OCR.
const zlib = require('zlib');

const WS_CODES = new Set([0x00, 0x09, 0x0a, 0x0c, 0x0d, 0x20]);
const DELIM_CODES = new Set([0x28, 0x29, 0x3c, 0x3e, 0x5b, 0x5d, 0x7b, 0x7d, 0x2f, 0x25]);

function isWs(code) { return WS_CODES.has(code); }
function isDelim(code) { return DELIM_CODES.has(code); }

function findStreamKeyword(text, start) {
  const re = /\bstream(?:\r\n|\n|\r)/g;
  re.lastIndex = start;
  const match = re.exec(text);
  return match ? match.index : -1;
}

function readObject(text, buf, start) {
  const streamIdx = findStreamKeyword(text, start);
  const endObjIdx = text.indexOf('endobj', start);
  if (streamIdx === -1 || (endObjIdx !== -1 && endObjIdx < streamIdx)) {
    const end = endObjIdx === -1 ? Math.min(text.length, start + 8192) : endObjIdx;
    return { obj: { dict: text.slice(start, end), raw: null, decoded: null }, next: end + 6 };
  }
  const dict = text.slice(start, streamIdx);
  let dataStart = text.indexOf('\n', streamIdx);
  dataStart = dataStart === -1 ? streamIdx + 6 : dataStart + 1;
  const lengthMatch = dict.match(/\/Length\s+(\d+)(?!\s+\d+\s+R)/);
  let dataEnd;
  if (lengthMatch) {
    dataEnd = Math.min(buf.length, dataStart + Number(lengthMatch[1]));
  } else {
    const endStream = text.indexOf('endstream', dataStart);
    dataEnd = endStream === -1 ? buf.length : endStream;
    while (dataEnd > dataStart && (text[dataEnd - 1] === '\n' || text[dataEnd - 1] === '\r')) dataEnd -= 1;
  }
  const raw = buf.subarray(dataStart, dataEnd);
  const after = text.indexOf('endobj', dataEnd);
  return { obj: { dict, raw, decoded: null }, next: after === -1 ? buf.length : after + 6 };
}

function scanObjects(buf) {
  const text = buf.toString('latin1');
  const objects = new Map();
  const re = /(?:^|[^0-9])(\d+)\s+(\d+)\s+obj\b/g;
  let match;
  while ((match = re.exec(text))) {
    const id = Number(match[1]);
    const start = re.lastIndex;
    const parsed = readObject(text, buf, start);
    if (!objects.has(id)) objects.set(id, parsed.obj);
    re.lastIndex = parsed.next;
  }
  return objects;
}

function decodeStream(obj) {
  if (!obj || !obj.raw) return null;
  if (obj.decoded) return obj.decoded;
  const filterMatch = obj.dict.match(/\/Filter\s*(\[[^\]]*\]|\/\w+)/);
  const filter = filterMatch ? filterMatch[1] : '';
  let data = null;
  if (!filter) data = Buffer.from(obj.raw);
  else if (/FlateDecode/.test(filter)) {
    try { data = zlib.inflateSync(obj.raw); } catch {
      try { data = zlib.inflateRawSync(obj.raw); } catch { data = null; }
    }
  }
  if (data) obj.decoded = data;
  return data;
}

function expandObjectStreams(objects) {
  const streams = Array.from(objects.values()).filter((obj) => /\/Type\s*\/ObjStm/.test(obj.dict));
  streams.forEach((obj) => {
    const data = decodeStream(obj);
    if (!data) return;
    const count = Number((obj.dict.match(/\/N\s+(\d+)/) || [])[1] || 0);
    const first = Number((obj.dict.match(/\/First\s+(\d+)/) || [])[1] || 0);
    if (!first || first > data.length) return;
    const numbers = (data.subarray(0, first).toString('latin1').match(/\d+/g) || []).map(Number);
    const pairs = [];
    for (let i = 0; i + 1 < numbers.length && pairs.length < count; i += 2) {
      pairs.push({ id: numbers[i], offset: numbers[i + 1] });
    }
    pairs.forEach((pair, index) => {
      const end = index + 1 < pairs.length ? first + pairs[index + 1].offset : data.length;
      const body = data.subarray(first + pair.offset, end).toString('latin1');
      if (!objects.has(pair.id)) objects.set(pair.id, { dict: body, raw: null, decoded: null });
    });
  });
}

function collectPageIds(objects) {
  const pages = [];
  const visited = new Set();
  let rootId = null;
  for (const obj of objects.values()) {
    const ref = obj.dict.match(/\/Type\s*\/Catalog[\s\S]*?\/Pages\s+(\d+)\s+\d+\s+R/);
    if (ref) { rootId = Number(ref[1]); break; }
  }
  const walk = (id, depth) => {
    if (depth > 60 || visited.has(id) || pages.length > 800) return;
    visited.add(id);
    const node = objects.get(id);
    if (!node) return;
    if (/\/Type\s*\/Page\b/.test(node.dict)) { pages.push(id); return; }
    const kids = node.dict.match(/\/Kids\s*\[([\s\S]*?)\]/);
    if (!kids) return;
    Array.from(kids[1].matchAll(/(\d+)\s+\d+\s+R/g)).forEach((m) => walk(Number(m[1]), depth + 1));
  };
  if (rootId != null) walk(rootId, 0);
  if (pages.length === 0) {
    Array.from(objects.entries()).forEach(([id, obj]) => {
      if (/\/Type\s*\/Page\b/.test(obj.dict)) pages.push(id);
    });
    pages.sort((a, b) => a - b);
  }
  return pages;
}

function sliceBalancedDict(text, fromIndex) {
  let depth = 0;
  let index = fromIndex;
  while (index < text.length - 1) {
    if (text[index] === '<' && text[index + 1] === '<') { depth += 1; index += 2; continue; }
    if (text[index] === '>' && text[index + 1] === '>') {
      depth -= 1;
      index += 2;
      if (depth === 0) return text.slice(fromIndex, index);
      continue;
    }
    index += 1;
  }
  return text.slice(fromIndex);
}

function pageFontRefs(pageDict, objects) {
  let resources = '';
  const inline = pageDict.match(/\/Resources\s*<</);
  if (inline) resources = sliceBalancedDict(pageDict, inline.index + inline[0].length - 2);
  else {
    const ref = pageDict.match(/\/Resources\s+(\d+)\s+\d+\s+R/);
    if (ref) resources = (objects.get(Number(ref[1])) || {}).dict || '';
  }
  const block = resources.match(/\/Font\s*<</);
  if (!block) return new Map();
  const fonts = new Map();
  const dict = sliceBalancedDict(resources, block.index + block[0].length - 2);
  Array.from(dict.matchAll(/\/([\w.+-]+)\s+(\d+)\s+\d+\s+R/g)).forEach((m) => fonts.set(m[1], Number(m[2])));
  return fonts;
}

function pageContentStreams(pageObj, objects) {
  const match = pageObj.dict.match(/\/Contents\s*(\[[\s\S]*?\]|\d+\s+\d+\s+R)/);
  if (!match) return [];
  const refs = match[1].startsWith('[')
    ? Array.from(match[1].matchAll(/(\d+)\s+\d+\s+R/g)).map((m) => Number(m[1]))
    : [Number((match[1].match(/(\d+)\s+\d+\s+R/) || [])[1])];
  return refs.map((id) => objects.get(id)).filter(Boolean);
}

function hexToText(hex) {
  const clean = String(hex || '').replace(/[^0-9a-fA-F]/g, '');
  let out = '';
  let index = 0;
  for (; index + 3 < clean.length; index += 4) out += String.fromCharCode(parseInt(clean.slice(index, index + 4), 16));
  if (clean.length - index === 2) out += String.fromCharCode(parseInt(clean.slice(index), 16));
  return out;
}

function parseCMap(text) {
  const map = new Map();
  let bytes = 1;
  const sourceLength = (hex) => String(hex).replace(/[^0-9a-fA-F]/g, '').length / 2;
  const record = (srcHex, dst) => {
    bytes = Math.max(bytes, sourceLength(srcHex));
    map.set(parseInt(srcHex, 16), dst);
  };
  const charBlocks = text.match(/beginbfchar[\s\S]*?endbfchar/g) || [];
  charBlocks.forEach((block) => {
    Array.from(block.matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]*)>/g)).forEach((m) => record(m[1], hexToText(m[2])));
  });
  const rangeBlocks = text.match(/beginbfrange[\s\S]*?endbfrange/g) || [];
  rangeBlocks.forEach((block) => {
    const entryRe = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(?:<([0-9a-fA-F]*)>|\[([\s\S]*?)\])/g;
    let m;
    while ((m = entryRe.exec(block))) {
      const start = parseInt(m[1], 16);
      const end = Math.min(parseInt(m[2], 16), start + 65535);
      bytes = Math.max(bytes, sourceLength(m[1]));
      if (m[3] !== undefined) {
        const base = parseInt(m[3], 16) || 0;
        const width = Math.max(4, m[3].length);
        for (let code = start; code <= end; code += 1) {
          map.set(code, hexToText((base + code - start).toString(16).padStart(width, '0')));
        }
      } else {
        const items = Array.from(m[4].matchAll(/<([0-9a-fA-F]*)>/g)).map((x) => x[1]);
        items.forEach((hex, offset) => { if (start + offset <= end) map.set(start + offset, hexToText(hex)); });
      }
    }
  });
  return { map, bytes: Math.min(Math.max(bytes, 1), 4) };
}

function fontCMap(fontId, objects) {
  const font = objects.get(fontId);
  if (!font) return null;
  const ref = font.dict.match(/\/ToUnicode\s+(\d+)\s+\d+\s+R/);
  if (!ref) return null;
  const data = decodeStream(objects.get(Number(ref[1])));
  return data ? parseCMap(data.toString('latin1')) : null;
}

function decodePdfBytes(bytesStr, cmap) {
  const bytes = Buffer.from(bytesStr, 'latin1');
  if (!cmap || cmap.map.size === 0) {
    if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
      let out = '';
      for (let i = 2; i + 1 < bytes.length; i += 2) out += String.fromCharCode(bytes.readUInt16BE(i));
      return out;
    }
    const utf8 = bytes.toString('utf8');
    return utf8.includes('\uFFFD') ? bytes.toString('latin1') : utf8;
  }
  const step = cmap.bytes;
  let out = '';
  for (let i = 0; i < bytes.length; i += step) {
    const width = Math.min(step, bytes.length - i);
    const code = width === 1 ? bytes[i] : bytes.readUIntBE(i, width);
    const mapped = cmap.map.get(code);
    if (mapped !== undefined) out += mapped;
  }
  return out;
}

function readLiteralString(source, start) {
  let index = start + 1;
  let depth = 1;
  let out = '';
  while (index < source.length && depth > 0) {
    const ch = source[index];
    if (ch === '\\') {
      const next = source[index + 1] || '';
      index += 2;
      if (next === 'n') out += '\n';
      else if (next === 'r') out += '\r';
      else if (next === 't') out += '\t';
      else if (next === 'b') out += '\b';
      else if (next === 'f') out += '\f';
      else if (next === '\r' || next === '\n') { if (next === '\r' && source[index] === '\n') index += 1; }
      else if (/[0-7]/.test(next)) {
        let oct = next;
        while (oct.length < 3 && /[0-7]/.test(source[index] || '')) { oct += source[index]; index += 1; }
        out += String.fromCharCode(parseInt(oct, 8) & 0xff);
      } else out += next;
      continue;
    }
    if (ch === '(') { depth += 1; out += ch; index += 1; continue; }
    if (ch === ')') { depth -= 1; if (depth > 0) out += ch; index += 1; continue; }
    out += ch;
    index += 1;
  }
  return { value: out, next: index };
}

function tokenizeContent(source) {
  const tokens = [];
  let index = 0;
  while (index < source.length) {
    const ch = source[index];
    if (isWs(source.charCodeAt(index))) { index += 1; continue; }
    if (ch === '%') { while (index < source.length && source[index] !== '\n' && source[index] !== '\r') index += 1; continue; }
    if (ch === '(') {
      const literal = readLiteralString(source, index);
      tokens.push({ t: 'str', v: literal.value });
      index = literal.next;
      continue;
    }
    if (ch === '<' && source[index + 1] === '<') { tokens.push({ t: 'op', v: '<<' }); index += 2; continue; }
    if (ch === '>' && source[index + 1] === '>') { tokens.push({ t: 'op', v: '>>' }); index += 2; continue; }
    if (ch === '<' && source[index + 1] !== '<') {
      const end = source.indexOf('>', index);
      const hex = source.slice(index + 1, end === -1 ? source.length : end).replace(/[^0-9a-fA-F]/g, '');
      tokens.push({ t: 'str', v: Buffer.from(hex.length % 2 ? `${hex}0` : hex, 'hex').toString('latin1') });
      index = end === -1 ? source.length : end + 1;
      continue;
    }
    if (ch === '[' || ch === ']') { tokens.push({ t: ch }); index += 1; continue; }
    if (ch === '/') {
      let end = index + 1;
      while (end < source.length && !isWs(source.charCodeAt(end)) && !isDelim(source.charCodeAt(end))) end += 1;
      tokens.push({ t: 'name', v: source.slice(index + 1, end) });
      index = end;
      continue;
    }
    let end = index;
    while (end < source.length && !isWs(source.charCodeAt(end)) && !isDelim(source.charCodeAt(end))) end += 1;
    if (end === index) { index += 1; continue; }
    const word = source.slice(index, end);
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(word)) tokens.push({ t: 'num', v: Number(word) });
    else tokens.push({ t: 'op', v: word });
    index = end;
  }
  return tokens;
}

function createEmitter() {
  const out = [];
  const last = () => out[out.length - 1] || '';
  return {
    text: (value) => { if (value) out.push(value); },
    space: () => { if (out.length && !/\s$/.test(last())) out.push(' '); },
    newline: () => { if (out.length && last() !== '\n') out.push('\n'); },
    done: () => out.join('').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
  };
}

function applyTextOperator(op, operands, state) {
  const { emit, decode } = state;
  if (op === 'Tf') {
    const name = operands[operands.length - 2];
    if (name && name.t === 'name') state.font = state.fonts.get(name.v) || null;
  } else if (op === 'Tj' || op === "'" || op === '"') {
    if (op !== 'Tj') emit.newline();
    const str = operands[operands.length - 1];
    if (str && str.t === 'str') emit.text(decode(str.v, state.font));
  } else if (op === 'TJ') {
    const arr = operands[operands.length - 1];
    if (arr && arr.t === 'arr') {
      arr.v.forEach((item) => {
        if (item.t === 'str') emit.text(decode(item.v, state.font));
        else if (item.t === 'num' && item.v <= -180) emit.space();
      });
    }
  } else if (op === 'Td' || op === 'TD') {
    const ty = operands[operands.length - 1];
    if (ty && ty.t === 'num' && Math.abs(ty.v) > 0.5) emit.newline();
  } else if (op === 'T*' || op === 'BT') {
    emit.newline();
  } else if (op === 'Tm') {
    const y = operands[operands.length - 1];
    if (y && y.t === 'num') {
      if (state.lastY !== null && Math.abs(y.v - state.lastY) > 2) emit.newline();
      state.lastY = y.v;
    }
  }
}

function extractContentText(source, fontMaps) {
  const emit = createEmitter();
  const state = {
    emit,
    fonts: fontMaps,
    font: null,
    lastY: null,
    decode: decodePdfBytes
  };
  const tokens = tokenizeContent(source);
  let operands = [];
  let array = null;
  tokens.forEach((token) => {
    if (array) {
      if (token.t === ']') { operands.push({ t: 'arr', v: array }); array = null; } else array.push(token);
      return;
    }
    if (token.t === '[') { array = []; return; }
    if (token.t === 'str' || token.t === 'name' || token.t === 'num') { operands.push(token); return; }
    if (token.t === 'op') applyTextOperator(token.v, operands, state);
    operands = [];
  });
  return emit.done();
}

function pageToText(pageObj, objects) {
  const fontMaps = new Map();
  pageFontRefs(pageObj.dict, objects).forEach((fontId, name) => {
    const cmap = fontCMap(fontId, objects);
    if (cmap) fontMaps.set(name, cmap);
  });
  return pageContentStreams(pageObj, objects)
    .map((stream) => {
      const data = decodeStream(stream);
      return data ? extractContentText(data.toString('latin1'), fontMaps) : '';
    })
    .filter(Boolean)
    .join('\n');
}

function extractPdf(buf) {
  if (!buf.subarray(0, 1024).toString('latin1').includes('%PDF-')) throw new Error('不是有效的 PDF 文件');
  const objects = scanObjects(buf);
  expandObjectStreams(objects);
  const pageIds = collectPageIds(objects);
  if (pageIds.length === 0) throw new Error('PDF 中没有找到页面');
  const sections = [];
  pageIds.forEach((id, index) => {
    const pageText = pageToText(objects.get(id), objects);
    if (pageText) sections.push(`【第 ${index + 1} 页】\n${pageText}`);
  });
  if (sections.length === 0) {
    throw new Error('未从 PDF 中解析到文本（可能是扫描版 PDF，需要 OCR 后再上传）');
  }
  return { kind: 'PDF', text: sections.join('\n\n'), meta: { pages: pageIds.length } };
}

module.exports = { extractPdf, tokenizeContent, parseCMap, decodePdfBytes };
