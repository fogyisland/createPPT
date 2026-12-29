import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  TEMPLATES,
  listTemplates,
  getTemplate,
  parseThemeXml,
  extractThemeFromBuffer,
  extractThemeFromPptx
} from '../src/main/templates.js';
import { THEMES } from '../src/main/themes.js';

function crc32(buffer) {
  let crc = 0xFFFFFFFF;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xEDB88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function makeStoredZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  entries.forEach(([name, text]) => {
    const nameBuf = Buffer.from(name, 'utf8');
    const data = Buffer.from(text, 'utf8');
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    locals.push(local, nameBuf, data);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBuf);
    offset += 30 + nameBuf.length + data.length;
  });
  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...centrals, eocd]);
}

const THEME_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Brand">
  <a:themeElements>
    <a:clrScheme name="Brand">
      <a:dk1><a:srgbClr val="1A1A1A"/></a:dk1>
      <a:lt1><a:sysClr val="window" lastClr="F7F4EE"/></a:lt1>
      <a:dk2><a:srgbClr val="333333"/></a:dk2>
      <a:lt2><a:srgbClr val="EEEEEE"/></a:lt2>
      <a:accent1><a:srgbClr val="0B6E4F"/></a:accent1>
      <a:accent2><a:srgbClr val="C84B31"/></a:accent2>
      <a:accent3><a:srgbClr val="2D6A9F"/></a:accent3>
    </a:clrScheme>
    <a:fontScheme name="Brand">
      <a:majorFont><a:latin typeface="Georgia"/><a:ea typeface=""/></a:majorFont>
      <a:minorFont><a:latin typeface="Aptos"/><a:ea typeface=""/></a:minorFont>
    </a:fontScheme>
  </a:themeElements>
</a:theme>`;

describe('deck templates', () => {
  it('ships six industry templates wired to real themes and directions', () => {
    expect(TEMPLATES).toHaveLength(6);
    const ids = TEMPLATES.map((template) => template.id);
    expect(new Set(ids).size).toBe(6);
    TEMPLATES.forEach((template) => {
      expect(template.name.length).toBeGreaterThan(1);
      expect(template.description.length).toBeGreaterThan(8);
      expect(THEMES[template.themeId]).toBeDefined();
      expect(template.pages).toBeGreaterThanOrEqual(3);
      expect(template.pages).toBeLessThanOrEqual(20);
      expect(typeof template.direction).toBe('string');
    });
  });

  it('lists copies so callers cannot mutate the registry', () => {
    const list = listTemplates();
    list[0].pages = 99;
    expect(TEMPLATES[0].pages).not.toBe(99);
    expect(getTemplate('pitch')).toMatchObject({ direction: 'pitch', themeId: 'midnight' });
    expect(getTemplate('missing')).toBeNull();
  });
});

describe('.pptx theme extraction', () => {
  it('maps the Office theme scheme to palette overrides and fonts', () => {
    const palette = parseThemeXml(THEME_XML);
    expect(palette).toEqual({
      primary: '0B6E4F',
      secondary: 'C84B31',
      accent: '2D6A9F',
      bg: 'F7F4EE',
      text: '1A1A1A',
      font: 'Aptos'
    });
  });

  it('throws a clear error when accent1 is missing', () => {
    expect(() => parseThemeXml('<a:theme><a:clrScheme></a:clrScheme></a:theme>'))
      .toThrow('未在该 .pptx 中找到主题配色');
  });

  it('reads theme1.xml out of a stored .pptx archive', () => {
    const buffer = makeStoredZip([['ppt/theme/theme1.xml', THEME_XML]]);
    expect(extractThemeFromBuffer(buffer).primary).toBe('0B6E4F');
  });

  it('reports archives without a theme entry and invalid buffers', () => {
    const buffer = makeStoredZip([['docProps/core.xml', '<core/>']]);
    expect(() => extractThemeFromBuffer(buffer)).toThrow('缺少主题定义');
    expect(() => extractThemeFromBuffer(Buffer.from('not a zip'))).toThrow('不是有效的 ZIP');
    expect(() => extractThemeFromBuffer(Buffer.alloc(0))).toThrow('文件内容为空');
  });

  it('reads a .pptx file from disk and rejects other extensions', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ppt-theme-'));
    try {
      const file = path.join(dir, 'brand.pptx');
      fs.writeFileSync(file, makeStoredZip([['ppt/theme/theme1.xml', THEME_XML]]));
      expect(extractThemeFromPptx(file).primary).toBe('0B6E4F');

      const txt = path.join(dir, 'notes.txt');
      fs.writeFileSync(txt, 'x');
      expect(() => extractThemeFromPptx(txt)).toThrow('仅支持 .pptx 文件提取主题');
      expect(() => extractThemeFromPptx(path.join(dir, 'missing.pptx'))).toThrow('无法读取文件');
      expect(() => extractThemeFromPptx('')).toThrow('缺少文件路径');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
