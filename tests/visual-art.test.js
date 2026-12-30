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
  buildVisualHtml,
  normalizeVisualStyle,
  resolveVisualStyle,
  pageFingerprint,
  CONCRETE_STYLES
} from '../src/main/visual-art.js';
import { resolveTheme } from '../src/main/themes.js';
import { selectIconId, renderIconBadge } from '../src/main/visual-icons.js';

describe('motif catalog', () => {
  it('exposes fourteen unique motifs with labels and hints', () => {
    expect(MOTIF_IDS.length).toBe(14);
    expect(new Set(MOTIF_IDS).size).toBe(14);
    for (const motif of MOTIFS) {
      expect(motif.label).toBeTruthy();
      expect(motif.hint).toBeTruthy();
      expect(motif.keywords.length).toBeGreaterThanOrEqual(5);
      expect(new Set(motif.keywords).size).toBe(motif.keywords.length);
    }
    expect(motifLabel('growth')).toBe('增长阶梯');
    expect(motifLabel('shield')).toBe('安全护盾');
    expect(motifLabel('brain')).toBe('智能引擎');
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
    expect(selectMotif({ title: '数据安全与合规风控', content: ['隐私防护保障'] }, 2)).toBe('shield');
    expect(selectMotif({ title: '大模型智能引擎', content: ['算力算法推理'] }, 2)).toBe('brain');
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

  it('produces structurally varied compositions across seeds for multi-variant motifs', () => {
    const outputs = new Set();
    for (let i = 0; i < 12; i += 1) {
      const svg = buildVisualSvg({
        theme: THEMES.corporate,
        motif: 'growth',
        style: 'studio3d',
        seed: `variant-probe-${i}`
      });
      expect(svg).not.toContain('NaN');
      expect(svg).not.toContain('undefined');
      outputs.add(svg.replace(/[\d.-]+/g, '#'));
    }
    expect(outputs.size).toBeGreaterThanOrEqual(2);
  });

  it('selects semantic vector icons and embeds an icon badge in generated SVGs', () => {
    expect(selectIconId({ title: '安全合规架构', content: ['隐私防护'] }, 'spark')).toBe('shield');
    expect(selectIconId({ title: 'AI 算力引擎', content: ['大模型推理'] }, 'spark')).toBe('cpu');
    const badge = renderIconBadge(100, 100, 36, 'rocket', { frameInk: '1A2230', deepA: '0B1220', hot: '38BDF8', isLightBg: false });
    expect(badge).toContain('<circle');
    expect(badge).toContain('<path');
    const svg = buildVisualSvg({
      theme: THEMES.corporate,
      motif: 'shield',
      page: { title: '数据安全防护', content: ['风控合规'] },
      seed: 'icon-test'
    });
    expect(svg).toContain('M12 22s8-4 8-10');
  });

  it('supports the One Skill dark glassmorphism style across all motifs', () => {
    expect(CONCRETE_STYLES).toContain('one_skill');
    expect(normalizeVisualStyle('one_skill')).toBe('one_skill');
    for (const motif of MOTIF_IDS) {
      const svg = buildVisualSvg({
        theme: THEMES.midnight,
        motif,
        style: 'one_skill',
        seed: `oneskill-${motif}`
      });
      expect(svg).toContain('oneSkillRim');
      expect(svg).toContain('#0F1117');
      expect(svg).not.toContain('NaN');
      expect(svg).not.toContain('undefined');
    }
  });

  it('unifies illustrations with dark mode themes even for auto or light-oriented styles', () => {
    const darkTheme = resolveTheme('corporate', '', null, 'dark');
    const picked = resolveVisualStyle('auto', 0, 'dark-sync', { topic: '复盘汇报', page: { title: '年度复盘' }, direction: 'review', theme: darkTheme });
    expect(['editorial', 'minimal3d', 'clay', 'pastel_paper', 'nordic_mist', 'warm_sand']).not.toContain(picked);
    const svg = buildVisualSvg({ theme: darkTheme, motif: 'growth', style: 'editorial', seed: 'dark-editorial' });
    expect(svg).toContain(`#${darkTheme.bg}`);
    expect(svg).not.toContain('#FFFFFF" offset="0"');
  });
});

describe('content sensitive illustrations', () => {
  const basePage = {
    title: '客户增长拐点',
    summary: '增量市场见顶，增长来自留存',
    content: ['获客成本上升 30%', '复购率提升到 42%']
  };

  it('fingerprints the title, key message and bullets', () => {
    const fingerprint = pageFingerprint(basePage);
    expect(fingerprint).toContain('客户增长拐点');
    expect(fingerprint).toContain('获客成本上升 30%');
    expect(pageFingerprint({ ...basePage, content: ['获客成本上升 30%', '复购率提升到 42%'] })).toBe(fingerprint);
    // Bullet order is part of the page identity, so reordering counts as new copy.
    expect(pageFingerprint({ ...basePage, content: ['复购率提升到 42%', '获客成本上升 30%'] })).not.toBe(fingerprint);
    expect(pageFingerprint({ ...basePage, content: ['完全不同的要点'] })).not.toBe(fingerprint);
  });

  it('produces a new illustration when the page copy changes', () => {
    const before = buildVisualHtml({ theme: THEMES.corporate, page: basePage, index: 2, motif: 'growth', style: 'duotone' });
    const after = buildVisualHtml({
      theme: THEMES.corporate,
      page: { ...basePage, content: ['企业客户续约率提升到 42%', '单客服务成本下降 18%'] },
      index: 2,
      motif: 'growth',
      style: 'duotone'
    });
    expect(after.html).not.toBe(before.html);
  });

  it('stays reproducible for identical copy and varies with the redraw variant', () => {
    const first = buildVisualHtml({ theme: THEMES.corporate, page: basePage, index: 2, motif: 'growth', style: 'duotone' });
    const again = buildVisualHtml({ theme: THEMES.corporate, page: basePage, index: 2, motif: 'growth', style: 'duotone' });
    const variant = buildVisualHtml({ theme: THEMES.corporate, page: basePage, index: 2, motif: 'growth', style: 'duotone', variant: 1 });
    expect(again.html).toBe(first.html);
    expect(variant.html).not.toBe(first.html);
  });

  it('derives the fallback motif from the page copy', () => {
    const first = selectMotif({ title: '关于我们', content: [] }, 4);
    const same = selectMotif({ title: '关于我们', content: [] }, 4);
    const different = selectMotif({ title: '关于我们', content: ['渠道结构与线上占比的全新变化'] }, 4);
    expect(same).toBe(first);
    expect(MOTIF_IDS).toContain(different);
  });
});
