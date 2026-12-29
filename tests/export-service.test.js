import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import exportService from '../src/main/export-service.js';

const tempDirs = [];

function makeTempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'createppt-export-'));
  tempDirs.push(dir);
  return dir;
}

afterAll(() => {
  tempDirs.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true }));
});

const sampleContent = {
  title: '数据驱动增长',
  outline: [
    { title: '数据驱动增长', summary: '年度复盘', content: ['从指标到行动', '让复盘可持续'] },
    { title: '目录', content: ['一、现状', '二、机会', '三、行动'] },
    { title: '第一部分 现状', summary: '增长进入存量竞争', content: ['获客成本持续走高'] },
    { title: '核心指标', summary: '三个关键数字说明一切', content: ['42% 留存率', '18% 转化率', '27% 复购率'] }
  ]
};

describe('buildPngPaths', () => {
  it('numbers slides next to the chosen file with zero padded suffixes', () => {
    const dir = 'E:\\decks';
    const outputs = exportService.buildPngPaths(path.join(dir, 'deck.png'), 12);
    expect(outputs).toHaveLength(12);
    expect(path.basename(outputs[0])).toBe('deck-01.png');
    expect(path.basename(outputs[11])).toBe('deck-12.png');
    expect(path.dirname(outputs[0])).toBe(dir);
  });

  it('returns an empty list for non-positive counts', () => {
    expect(exportService.buildPngPaths('deck.png', 0)).toEqual([]);
    expect(exportService.buildPngPaths('deck.png', -3)).toEqual([]);
  });
});

describe('resolveExportImages', () => {
  it('keeps data and http urls, and inlines local files as data urls', () => {
    const dir = makeTempDir();
    const file = path.join(dir, 'shot.png');
    fs.writeFileSync(file, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    const resolved = exportService.resolveExportImages({
      0: 'data:image/png;base64,AAAA',
      1: 'https://example.com/a.jpg',
      2: file,
      3: path.join(dir, 'missing.png'),
      4: ''
    });
    expect(resolved[0]).toBe('data:image/png;base64,AAAA');
    expect(resolved[1]).toBe('https://example.com/a.jpg');
    expect(resolved[2]).toBe(`data:image/png;base64,${Buffer.from([0x89, 0x50, 0x4e, 0x47]).toString('base64')}`);
    expect(resolved[3]).toBeUndefined();
    expect(resolved[4]).toBeUndefined();
  });
});

describe('buildExportPayload', () => {
  it('builds the same slide descriptors as the live preview', () => {
    const payload = exportService.buildExportPayload({
      content: sampleContent,
      themeId: 'corporate',
      topic: '数据驱动增长',
      images: { 3: 'data:image/png;base64,AAAA' }
    });
    expect(payload.model.deckTitle).toBe('数据驱动增长');
    expect(payload.model.slides.map((slide) => slide.kind)).toEqual(['cover', 'toc', 'content', 'content', 'closing']);
    expect(payload.images[3]).toBe('data:image/png;base64,AAAA');
    expect(payload.model.slides[2].layout).toBe('section');
    // Metrics keep their stats layout even when an illustration exists (P0).
    expect(payload.model.slides[3].layout).toBe('stats');
    expect(payload.model.slides[3].hasImage).toBe(true);
    expect(payload.model.slides[3].imageSupported).toBe(false);
  });

  it('describes metric pages as stats when no illustration is attached', () => {
    const payload = exportService.buildExportPayload({ content: sampleContent, themeId: 'corporate' });
    const statsSlide = payload.model.slides[3];
    expect(statsSlide.layout).toBe('stats');
    expect(statsSlide.metrics).toHaveLength(3);
  });

  it('rejects an empty outline instead of exporting a blank file', () => {
    expect(() => exportService.buildExportPayload({ content: { title: '空', outline: [] } }))
      .toThrow('大纲为空，无法导出');
  });
});

describe('exportDeck guards', () => {
  it('reports a user cancel when no file path is chosen', async () => {
    const result = await exportService.exportDeck({ format: 'pdf', filePath: '', payload: {} });
    expect(result).toEqual({ success: false, canceled: true, error: '用户取消保存' });
  });

  it('rejects unknown formats', async () => {
    await expect(exportService.exportDeck({ format: 'keynote', filePath: 'x.key', payload: {} }))
      .rejects.toThrow('不支持的导出格式');
  });
});
