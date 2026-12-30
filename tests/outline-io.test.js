import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import outlineIo from '../src/main/outline-io.js';

const tempDirs = [];

function makeTempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'createppt-outline-'));
  tempDirs.push(dir);
  return dir;
}

afterAll(() => {
  tempDirs.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true }));
});

const sample = {
  title: '数据驱动增长',
  outline: [
    { title: '数据驱动增长', summary: '年度复盘', content: ['从指标到行动', '让复盘可持续'], notes: '开场先讲结论', visual: 'horizon' },
    { title: '目录', summary: '', content: [], notes: '', visual: 'compass' },
    { title: '核心指标', summary: '三个数字说明一切', content: ['85%|留存率', '3.2倍|转化效率'], notes: '强调对比', visual: '' }
  ]
};

describe('JSON export / import', () => {
  it('round-trips title, pages, notes and visual motif', () => {
    const text = outlineIo.toJson(sample);
    const parsed = outlineIo.fromJson(text);
    expect(parsed.title).toBe('数据驱动增长');
    expect(parsed.outline).toHaveLength(3);
    expect(parsed.outline[0]).toMatchObject({ page: 1, title: '数据驱动增长', summary: '年度复盘', visual: 'horizon' });
    expect(parsed.outline[2].content).toEqual(['85%|留存率', '3.2倍|转化效率']);
  });

  it('accepts a bare outline array and strips a BOM', () => {
    const text = `\uFEFF${JSON.stringify([{ title: '只有一页', content: ['要点'] }])}`;
    const parsed = outlineIo.fromJson(text);
    expect(parsed.title).toBe('');
    expect(parsed.outline[0].title).toBe('只有一页');
  });

  it('reports friendly errors for bad JSON or missing outline', () => {
    expect(() => outlineIo.fromJson('{ not json')).toThrow('JSON 解析失败');
    expect(() => outlineIo.fromJson('{"title":"x"}')).toThrow('缺少 outline 数组');
  });
});

describe('Markdown export / import', () => {
  it('round-trips a deck through the Markdown format', () => {
    const md = outlineIo.toMarkdown(sample);
    expect(md).toContain('# 数据驱动增长');
    expect(md).toContain('## 核心指标');
    expect(md).toContain('> 主旨：三个数字说明一切');
    expect(md).toContain('- 85%|留存率');
    expect(md).toContain('> 备注：强调对比');
    expect(md).toContain('<!-- visual: horizon -->');

    const parsed = outlineIo.fromMarkdown(md);
    expect(parsed.title).toBe('数据驱动增长');
    expect(parsed.outline).toHaveLength(3);
    expect(parsed.outline[0]).toMatchObject({ title: '数据驱动增长', summary: '年度复盘', notes: '开场先讲结论', visual: 'horizon' });
    expect(parsed.outline[2].content).toEqual(['85%|留存率', '3.2倍|转化效率']);
  });

  it('accepts plain blockquotes, numbered bullets and wrapped lines', () => {
    const md = [
      '## 一页大纲',
      '> 这是一句主旨',
      '1. 第一条要点',
      '2. 第二条要点',
      '续写的内容',
      '* 第三条要点'
    ].join('\n');
    const parsed = outlineIo.fromMarkdown(md);
    expect(parsed.outline).toHaveLength(1);
    expect(parsed.outline[0].summary).toBe('这是一句主旨');
    expect(parsed.outline[0].content).toEqual(['第一条要点', '第二条要点 续写的内容', '第三条要点']);
  });

  it('rejects Markdown without any page heading', () => {
    expect(() => outlineIo.fromMarkdown('# 只有标题\n\n一段说明文字')).toThrow('未找到页面');
  });
});

describe('Markdown from an arbitrary deck', () => {
  it('reads "# 标题" as a page title and "---" as a page break', () => {
    const md = [
      '# 演示标题',
      '',
      '# 结论页',
      '一段正文说明',
      '- 支撑点一',
      '- 支撑点二',
      '',
      '---',
      '',
      '# 第二页',
      '另一段正文'
    ].join('\n');
    const parsed = outlineIo.fromMarkdown(md);
    expect(parsed.title).toBe('演示标题');
    expect(parsed.outline).toHaveLength(2);
    expect(parsed.outline[0].title).toBe('结论页');
    expect(parsed.outline[0].content).toEqual(['一段正文说明', '支撑点一', '支撑点二']);
    expect(parsed.outline[1].title).toBe('第二页');
  });

  it('takes the deck title from the YAML front matter', () => {
    const md = ['---', 'title: 演示标题', '---', '', '## 正文页', '- 要点'].join('\n');
    const parsed = outlineIo.fromMarkdown(md);
    expect(parsed.title).toBe('演示标题');
    expect(parsed.outline).toHaveLength(1);
    expect(parsed.outline[0].title).toBe('正文页');
  });

  it('turns a numeric two column table into chart rows', () => {
    const md = [
      '## 收入趋势',
      '',
      '| 年份 | 收入 |',
      '| --- | --- |',
      '| 2021 | 120 |',
      '| 2022 | 150 |',
      '| 2023 | 190 |'
    ].join('\n');
    const parsed = outlineIo.fromMarkdown(md);
    // The header names the measure, so the rows are "label | value".
    expect(parsed.outline[0].content).toEqual(['2021|120', '2022|150', '2023|190']);
  });

  it('keeps a wider table as native table rows', () => {
    const md = [
      '## 产品对比',
      '',
      '| 产品 | 价格 | 说明 |',
      '| --- | --- | --- |',
      '| 甲 | 100 | 稳定 |',
      '| 乙 | 200 | 更快 |'
    ].join('\n');
    const parsed = outlineIo.fromMarkdown(md);
    expect(parsed.outline[0].content).toEqual(['产品|价格|说明', '甲|100|稳定', '乙|200|更快']);
  });

  it('never lets the separator row become a content row', () => {
    const md = ['## 页', '', '| a | b |', '| --- | --- |', '| 1 | 2 |'].join('\n');
    const parsed = outlineIo.fromMarkdown(md);
    expect(parsed.outline[0].content.join('\n')).not.toContain('---');
  });
});

describe('file helpers', () => {
  it('detects format by extension and content', () => {
    expect(outlineIo.detectFormat('deck.MD')).toBe('md');
    expect(outlineIo.detectFormat('deck.json')).toBe('json');
    expect(outlineIo.parseOutlineFile('deck.markdown', '## 页\n- 要点').outline[0].title).toBe('页');
    expect(outlineIo.parseOutlineFile('deck.txt', '[{"title":"页"}]').outline[0].title).toBe('页');
  });

  it('writes JSON and Markdown files that parse back', () => {
    const dir = makeTempDir();
    const jsonPath = path.join(dir, 'deck.json');
    const mdPath = path.join(dir, 'deck.md');
    outlineIo.writeOutlineFile(jsonPath, 'json', sample);
    outlineIo.writeOutlineFile(mdPath, 'md', sample);
    expect(outlineIo.parseOutlineFile(jsonPath, fs.readFileSync(jsonPath, 'utf8')).outline).toHaveLength(3);
    expect(outlineIo.parseOutlineFile(mdPath, fs.readFileSync(mdPath, 'utf8')).outline).toHaveLength(3);
  });
});
