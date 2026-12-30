import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { describe, it, expect } from 'vitest';
import { openZip } from '../src/main/zip-reader.js';
import { extractDocx } from '../src/main/docx-text.js';
import { extractPptx } from '../src/main/pptx-text.js';
import { extractPdf, parseCMap } from '../src/main/pdf-text.js';
import { extractDocumentText } from '../src/main/document-text.js';

function buildZip(files) {
  const chunks = [];
  const central = [];
  let offset = 0;
  files.forEach(({ name, data }) => {
    const nameBuf = Buffer.from(name, 'utf8');
    const content = Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8');
    const deflated = zlib.deflateRawSync(content);
    const useDeflate = deflated.length < content.length;
    const payload = useDeflate ? deflated : content;
    const method = useDeflate ? 8 : 0;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(payload.length, 18);
    local.writeUInt32LE(content.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    chunks.push(local, nameBuf, payload);
    const header = Buffer.alloc(46);
    header.writeUInt32LE(0x02014b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(20, 6);
    header.writeUInt16LE(0x0800, 8);
    header.writeUInt16LE(method, 10);
    header.writeUInt32LE(payload.length, 20);
    header.writeUInt32LE(content.length, 24);
    header.writeUInt16LE(nameBuf.length, 28);
    header.writeUInt32LE(offset, 42);
    central.push(header, nameBuf);
    offset += local.length + nameBuf.length + payload.length;
  });
  const centralBuf = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, centralBuf, eocd]);
}

function docxBuffer() {
  const xml = '<?xml version="1.0"?><w:document><w:body>'
    + '<w:p><w:r><w:t>第一段内容</w:t></w:r></w:p>'
    + '<w:p><w:r><w:t>Hello &amp; world</w:t><w:tab/><w:t>标签</w:t></w:r></w:p>'
    + '<w:p/>'
    + '</w:body></w:document>';
  return buildZip([{ name: 'word/document.xml', data: xml }]);
}

function pptxBuffer() {
  const presentation = '<p:presentation xmlns:p="p" xmlns:r="r"><p:sldIdLst>'
    + '<p:sldId id="256" r:id="rId2"/><p:sldId id="257" r:id="rId1"/></p:sldIdLst></p:presentation>';
  const rels = '<Relationships>'
    + '<Relationship Id="rId1" Type="slide" Target="slides/slide1.xml"/>'
    + '<Relationship Id="rId2" Type="slide" Target="slides/slide2.xml"/>'
    + '</Relationships>';
  const slide1 = '<p:sld><a:p><a:r><a:t>第一张</a:t></a:r></a:p></p:sld>';
  const slide2 = '<p:sld><a:p><a:r><a:t>真正的第二张</a:t></a:r></a:p><a:p><a:r><a:t>第二段</a:t></a:r></a:p></p:sld>';
  return buildZip([
    { name: 'ppt/presentation.xml', data: presentation },
    { name: 'ppt/_rels/presentation.xml.rels', data: rels },
    { name: 'ppt/slides/slide1.xml', data: slide1 },
    { name: 'ppt/slides/slide2.xml', data: slide2 }
  ]);
}

function pdfBuffer() {
  const stream = 'BT /F1 12 Tf 72 720 Td (Hello PDF) Tj 0 -16 Td (Second line) Tj ET';
  const compressed = zlib.deflateSync(Buffer.from(stream, 'latin1'));
  return Buffer.concat([
    Buffer.from('%PDF-1.4\n', 'latin1'),
    Buffer.from('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n', 'latin1'),
    Buffer.from('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n', 'latin1'),
    Buffer.from('3 0 obj\n<< /Type /Page /Parent 2 0 R /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n', 'latin1'),
    Buffer.from(`4 0 obj\n<< /Length ${compressed.length} /Filter /FlateDecode >>\nstream\n`, 'latin1'),
    compressed,
    Buffer.from('\nendstream\nendobj\n', 'latin1'),
    Buffer.from('5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n', 'latin1')
  ]);
}

function chinesePdfBuffer() {
  const cmap = '/CIDInit /ProcSet findresource begin\nbegincmap\n2 beginbfchar\n<0001> <4E2D>\n<0002> <6587>\nendbfchar\nendcmap';
  const cmapZip = zlib.deflateSync(Buffer.from(cmap, 'latin1'));
  const content = zlib.deflateSync(Buffer.from('BT /F1 12 Tf 72 720 Td <00010002> Tj ET', 'latin1'));
  return Buffer.concat([
    Buffer.from('%PDF-1.5\n', 'latin1'),
    Buffer.from('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n', 'latin1'),
    Buffer.from('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n', 'latin1'),
    Buffer.from('3 0 obj\n<< /Type /Page /Parent 2 0 R /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n', 'latin1'),
    Buffer.from(`4 0 obj\n<< /Length ${content.length} /Filter /FlateDecode >>\nstream\n`, 'latin1'),
    content,
    Buffer.from('\nendstream\nendobj\n5 0 obj\n<< /Type /Font /Subtype /Type0 /BaseFont /SimSun /Encoding /Identity-H /ToUnicode 6 0 R >>\nendobj\n', 'latin1'),
    Buffer.from(`6 0 obj\n<< /Length ${cmapZip.length} /Filter /FlateDecode >>\nstream\n`, 'latin1'),
    cmapZip,
    Buffer.from('\nendstream\nendobj\n', 'latin1')
  ]);
}

describe('ZIP reader', () => {
  it('reads stored and deflated entries', () => {
    const longText = '重复内容'.repeat(200);
    const zip = openZip(buildZip([
      { name: 'a.txt', data: 'short' },
      { name: 'b.txt', data: longText }
    ]));
    expect(zip.names().sort()).toEqual(['a.txt', 'b.txt']);
    expect(zip.readText('a.txt')).toBe('short');
    expect(zip.readText('b.txt')).toBe(longText);
    expect(zip.readText('missing.txt')).toBeNull();
  });

  it('rejects non-zip buffers', () => {
    expect(() => openZip(Buffer.from('not a zip file'))).toThrow('不是有效的 ZIP');
  });
});

describe('Word text extraction', () => {
  it('extracts paragraphs, entities, tabs and skips empty paragraphs', () => {
    const result = extractDocx(docxBuffer());
    expect(result.kind).toBe('Word');
    expect(result.text).toBe('第一段内容\nHello & world 标签');
    expect(result.meta.paragraphs).toBe(2);
  });

  it('fails clearly when the document body is missing', () => {
    const empty = buildZip([{ name: 'word/styles.xml', data: '<x/>' }]);
    expect(() => extractDocx(empty)).toThrow('缺少正文');
  });
});

describe('PPT text extraction', () => {
  it('follows the presentation slide order and labels each slide', () => {
    const result = extractPptx(pptxBuffer());
    expect(result.kind).toBe('PPT');
    expect(result.meta.slides).toBe(2);
    expect(result.text).toBe('【第 1 页】\n真正的第二张\n第二段\n\n【第 2 页】\n第一张');
  });
});

describe('PDF text extraction', () => {
  it('decodes literal strings from a FlateDecode content stream', () => {
    const result = extractPdf(pdfBuffer());
    expect(result.kind).toBe('PDF');
    expect(result.meta.pages).toBe(1);
    expect(result.text).toContain('【第 1 页】');
    expect(result.text).toContain('Hello PDF');
    expect(result.text).toContain('Second line');
    expect(result.text).toMatch(/Hello PDF\n+Second line/);
  });

  it('maps CID codes through the font ToUnicode CMap', () => {
    const result = extractPdf(chinesePdfBuffer());
    expect(result.text).toContain('中文');
  });

  it('rejects non-pdf buffers and scanned-only pdfs', () => {
    expect(() => extractPdf(Buffer.from('hello'))).toThrow('不是有效的 PDF');
    const blank = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n', 'latin1');
    expect(() => extractPdf(blank)).toThrow('没有找到页面');
  });

  it('parses bfrange entries including incrementing destinations', () => {
    const cmap = parseCMap('1 beginbfrange\n<0010> <0012> <0041>\n<0020> <0021> [<4E2D> <6587>]\nendbfrange');
    expect(cmap.map.get(0x10)).toBe('A');
    expect(cmap.map.get(0x12)).toBe('C');
    expect(cmap.map.get(0x20)).toBe('中');
    expect(cmap.map.get(0x21)).toBe('文');
    expect(cmap.bytes).toBe(2);
  });
});

describe('document dispatcher', () => {
  function withTempFile(name, data) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'createppt-doc-'));
    const file = path.join(dir, name);
    fs.writeFileSync(file, data);
    return file;
  }

  it('extracts docx / pptx / pdf files with metadata', () => {
    const docx = extractDocumentText(withTempFile('报告.docx', docxBuffer()));
    expect(docx).toMatchObject({ fileName: '报告.docx', kind: 'Word', clipped: false });
    expect(docx.chars).toBe(docx.text.length);

    const pptx = extractDocumentText(withTempFile('汇报.pptx', pptxBuffer()));
    expect(pptx.kind).toBe('PPT');
    expect(pptx.text).toContain('真正的第二张');

    const pdf = extractDocumentText(withTempFile('材料.pdf', pdfBuffer()));
    expect(pdf.kind).toBe('PDF');
    expect(pdf.text).toContain('Hello PDF');
  });

  it('reads a Markdown file as reference material', () => {
    const md = extractDocumentText(withTempFile('笔记.md', '# 标题\n\n正文内容\n\n- 要点一\n- 要点二'));
    expect(md).toMatchObject({ fileName: '笔记.md', kind: 'Markdown', clipped: false });
    expect(md.text).toContain('正文内容');
    expect(md.text).toContain('要点一');
  });

  it('explains unsupported formats and empty files', () => {
    expect(() => extractDocumentText(withTempFile('旧版.doc', 'x'))).toThrow('另存为 .docx / .pptx');
    expect(() => extractDocumentText(withTempFile('旧版.ppt', 'x'))).toThrow('另存为 .docx / .pptx');
    expect(() => extractDocumentText(withTempFile('notes.txt', 'x'))).toThrow('仅支持 Word');
    expect(() => extractDocumentText(withTempFile('empty.docx', ''))).toThrow('文件内容为空');
    expect(() => extractDocumentText(path.join(os.tmpdir(), 'missing-file-xyz.docx'))).toThrow('无法读取文件');
  });

  it('explains corrupted or legacy office files instead of leaking zip internals', () => {
    expect(() => extractDocumentText(withTempFile('改名.docx', 'legacy binary'))).toThrow('无法解析 Word 文档');
    expect(() => extractDocumentText(withTempFile('改名.pptx', 'legacy binary'))).toThrow('无法解析 PPT 文档');
  });
});
