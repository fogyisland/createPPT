import { describe, it, expect } from 'vitest';
import { THEMES, createCustomTheme } from '../src/main/themes.js';
import {
  MOTIFS,
  MOTIF_IDS,
  normalizeMotif,
  selectMotif,
  motifLabel,
  describeMotifGuides,
  buildVisualSvg,
  buildVisualHtml
} from '../src/main/visual-art.js';

describe('motif catalog', () => {
  it('exposes ten unique motifs with labels and hints', () => {
    expect(MOTIF_IDS.length).toBe(10);
    expect(new Set(MOTIF_IDS).size).toBe(10);
    for (const motif of MOTIFS) {
      expect(motif.label).toBeTruthy();
      expect(motif.hint).toBeTruthy();
      expect(motif.keywords.length).toBeGreaterThanOrEqual(5);
      expect(new Set(motif.keywords).size).toBe(motif.keywords.length);
    }
    expect(motifLabel('growth')).toBe('增长阶梯');
    expect(motifLabel('missing')).toBe('');
  });

  it('lists every motif in the prompt guide', () => {
    const guide = describeMotifGuides();
    for (const motif of MOTIFS) {
      expect(guide).toContain(motif.id);
      expect(guide).toContain(motif.label);
    }
  });

  it('normalizes ids case-insensitively and rejects unknown values', () => {
    expect(normalizeMotif('Growth')).toBe('growth');
    expect(normalizeMotif(' orbit ')).toBe('orbit');
    expect(normalizeMotif('unicorn')).toBe('');
    expect(normalizeMotif(null)).toBe('');
    expect(normalizeMotif(42)).toBe('');
  });
});

describe('motif selection', () => {
  it('honours an explicit motif from the outline', () => {
    expect(selectMotif({ title: '任意标题', content: [], visual: 'compass' }, 3)).toBe('compass');
    expect(selectMotif({ title: '任意标题', content: [], visual: 'nope' }, 3)).not.toBe('nope');
  });

  it('picks the motif whose keywords best match the slide copy', () => {
    expect(selectMotif({ title: '生态协同与平台连接', content: ['系统互联'] }, 2)).toBe('network');
    expect(selectMotif({ title: '业务增长路径', content: ['效率提升', '业绩翻倍'] }, 2)).toBe('growth');
    expect(selectMotif({ title: '数据驱动', content: ['分析指标与评估矩阵'] }, 2)).toBe('grid');
    expect(selectMotif({ title: '三阶段推进', content: ['实施流程与落地步骤'] }, 2)).toBe('flow');
  });

  it('avoids repeating the previous motif when another keyword matches', () => {
    const page = { title: '数据协同', content: [] };
    const first = selectMotif(page, 0, '');
    expect(['grid', 'network']).toContain(first);
    const second = selectMotif(page, 0, first);
    expect(['grid', 'network']).toContain(second);
    expect(second).not.toBe(first);
  });

  it('falls back to another motif when the outline repeats the previous one', () => {
    const page = { title: '方案概览', content: [], visual: 'compass' };
    expect(selectMotif(page, 2, '')).toBe('compass');
    expect(selectMotif(page, 2, 'compass')).not.toBe('compass');
  });

  it('falls back to a deterministic motif that differs from the previous one', () => {
    const page = { title: '关于我们', content: [] };
    const first = selectMotif(page, 4);
    expect(MOTIF_IDS).toContain(first);
    expect(selectMotif(page, 4)).toBe(first);
    expect(selectMotif(page, 4, first)).not.toBe(first);
    expect(MOTIF_IDS).toContain(selectMotif({}, 0));
  });
});

describe('visual SVG generation', () => {
  const samplePages = [
    { title: '生态协同', content: ['连接平台'] },
    { title: '数据增长', content: ['85%|效率提升'] }
  ];

  it('produces self-contained markup with no scripts, links or remote assets', () => {
    for (const motif of MOTIF_IDS) {
      const { html } = buildVisualHtml({
        theme: THEMES.corporate,
        page: samplePages[0],
        index: 0,
        motif
      });
      expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
      expect(html).toContain('<svg');
      expect(html).toContain('xmlns="http://www.w3.org/2000/svg"');
      expect(html).not.toMatch(/<script/i);
      expect(html).not.toMatch(/<img/i);
      expect(html).not.toMatch(/<link/i);
      expect(html).not.toMatch(/@import/i);
      expect(html).not.toMatch(/https?:\/\/(?!www\.w3\.org)/i);
      expect(html).not.toContain('undefined');
      expect(html).not.toContain('NaN');
    }
  });

  it('labels the generated scene with the motif name and embeds theme colors', () => {
    const theme = THEMES.ocean;
    const { motif, html } = buildVisualHtml({ theme, page: samplePages[0], index: 0, motif: 'orbit' });
    expect(motif).toBe('orbit');
    expect(html).toContain('aria-label="战略轨道"');
    expect(html).toContain(`#${theme.primary}`);
    expect(html).toContain(`#${theme.accent}`);
  });

  it('uses the outline motif when provided and derives one otherwise', () => {
    const explicit = buildVisualHtml({
      theme: THEMES.gold,
      page: { title: '任意', content: [], visual: 'wave' },
      index: 5
    });
    expect(explicit.motif).toBe('wave');
    const derived = buildVisualHtml({ theme: THEMES.gold, page: samplePages[1], index: 5 });
    expect(MOTIF_IDS).toContain(derived.motif);
  });

  it('is deterministic for the same seed and varies across seeds', () => {
    const first = buildVisualSvg({ theme: THEMES.corporate, motif: 'network', seed: 'a' });
    const second = buildVisualSvg({ theme: THEMES.corporate, motif: 'network', seed: 'a' });
    const other = buildVisualSvg({ theme: THEMES.corporate, motif: 'network', seed: 'b' });
    expect(first).toBe(second);
    expect(first).not.toBe(other);
  });

  it('renders every motif for built-in and custom themes', () => {
    const themes = [THEMES.corporate, THEMES.midnight, THEMES.gold, THEMES.mint, createCustomTheme('#1E88E5')];
    for (const theme of themes) {
      for (const motif of MOTIF_IDS) {
        const svg = buildVisualSvg({ theme, motif, seed: `${theme.id}-${motif}` });
        expect(svg).toContain('<svg');
        expect(svg).not.toContain('NaN');
        expect(svg).not.toContain('undefined');
        expect(svg).toMatch(/fill="#[0-9A-F]{6}"/);
      }
    }
  });
});
