import { describe, it, expect } from 'vitest';
import { THEMES, createCustomTheme } from '../src/main/themes.js';
import {
  MOTIFS,
  MOTIF_IDS,
  normalizeMotif,
  selectMotif,
  selectComposition,
  extractStructure,
  resolveDeckStyles,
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

describe('deck-wide illustration variety', () => {
  const techPages = [
    { title: '2026 AI 营销增长白皮书', summary: 'AI 让营销走向可复制的增长引擎', content: [], visual: 'horizon' },
    { title: '目录', summary: '', content: [], visual: 'compass' },
    { title: 'AI 正在重写营销的分工方式', summary: '工具替代执行', content: ['投放看人群', '创意靠模型'], visual: 'spark' },
    { title: '市场规模三年翻倍', summary: '', content: ['2023 年：120 亿', '2024 年：180 亿'], visual: 'growth' },
    { title: '三层能力模型', summary: '', content: ['数据层：统一资产', '模型层：智能生成'], visual: 'layers' },
    { title: '关键结论', summary: '', content: ['把时间花在更高价值的判断上'], visual: 'spark' }
  ];

  it('locks one rendering family per deck and keeps an accent style', () => {
    const family = resolveDeckStyles({ style: 'auto', topic: 'AI 营销增长', direction: 'auto', seed: 'deck-a' });
    expect(family.locked).toBe(false);
    expect(CONCRETE_STYLES).toContain(family.primary);
    expect(CONCRETE_STYLES).toContain(family.secondary);
    // The same deck always resolves the same family.
    const again = resolveDeckStyles({ style: 'auto', topic: 'AI 营销增长', direction: 'auto', seed: 'deck-a' });
    expect(again.primary).toBe(family.primary);
    expect(again.secondary).toBe(family.secondary);
  });

  it('lets an explicit style or combo win over the deck family', () => {
    expect(resolveDeckStyles({ style: 'duotone', topic: 'AI' }).primary).toBe('duotone');
    expect(resolveDeckStyles({ style: 'combo:clay,frosted', topic: 'AI' }).locked).toBe(true);
  });

  it('never repeats the style of the previous page', () => {
    let previousStyle = '';
    const styles = [];
    for (let index = 0; index < techPages.length; index += 1) {
      const page = techPages[index];
      const built = buildVisualHtml({
        theme: THEMES.corporate,
        page,
        index,
        topic: 'AI 营销增长',
        style: 'auto',
        previousStyle
      });
      styles.push(built.style);
      expect(built.style).not.toBe(previousStyle);
      previousStyle = built.style;
    }
    expect(new Set(styles).size).toBeGreaterThanOrEqual(3);
  });

  it('does not collapse a whole deck onto a single style', () => {
    const styles = new Set();
    for (let index = 0; index < 10; index += 1) {
      const built = buildVisualHtml({
        theme: THEMES.corporate,
        page: { title: `第 ${index} 页`, content: ['增长与效率提升'] },
        index,
        topic: 'AI 营销增长',
        style: 'auto'
      });
      styles.add(built.style);
    }
    expect(styles.size).toBeGreaterThanOrEqual(4);
  });

  it('keeps the explicit outline style untouched', () => {
    const built = buildVisualHtml({
      theme: THEMES.corporate,
      page: techPages[2],
      index: 2,
      style: 'duotone',
      previousStyle: 'duotone'
    });
    expect(built.style).toBe('duotone');
  });

  it('follows the deck topic when a page carries no copy of its own', () => {
    const tocPage = { title: '目录', summary: '', content: [] };
    const growthTopic = selectMotif(tocPage, 1, '', '增长与业绩翻倍');
    const securityTopic = selectMotif(tocPage, 1, '', '安全合规与隐私防护');
    expect(MOTIF_IDS).toContain(growthTopic);
    expect(MOTIF_IDS).toContain(securityTopic);
    expect(growthTopic).not.toBe(securityTopic);
  });

  it('produces a different artwork for every page of the same deck', () => {
    const rendered = new Set();
    let previousMotif = '';
    let previousStyle = '';
    for (let index = 0; index < techPages.length; index += 1) {
      const page = techPages[index];
      const built = buildVisualHtml({
        theme: THEMES.corporate,
        page,
        index,
        topic: 'AI 营销增长',
        style: 'auto',
        previousMotif,
        previousStyle
      });
      rendered.add(built.html);
      previousMotif = built.motif;
      previousStyle = built.style;
    }
    expect(rendered.size).toBe(techPages.length);
  });
});

describe('content driven composition', () => {
  it('never repeats the slide copy inside the illustration', () => {
    const svg = buildVisualSvg({
      theme: THEMES.corporate,
      motif: 'flow',
      seed: 'compose-1',
      page: { title: '关键举措', content: ['第一步 诊断资产', '第二步 试点验证', '第三步 复制推广'] },
      topic: '增长方案'
    });
    expect(svg).toContain('<svg');
    expect(svg).not.toContain('诊断资产');
    expect(svg).not.toContain('试点验证');
    expect(svg).not.toContain('复制推广');
  });

  it('turns the page numbers into bars instead of labels', () => {
    const structure = extractStructure({
      title: '市场规模',
      content: ['2023 年：120 亿', '2024 年：180 亿', '2025 年：245 亿']
    });
    expect(structure.kind).toBe('bars');
    expect(structure.series.map((item) => item.value)).toEqual([120, 180, 245]);
    const svg = buildVisualSvg({
      theme: THEMES.corporate,
      motif: 'growth',
      seed: 'bars-1',
      page: { title: '市场规模', content: ['2023 年：120 亿', '2024 年：180 亿', '2025 年：245 亿'] }
    });
    expect(svg).not.toContain('120 亿');
    expect(svg).toContain('<rect');
  });

  it('counts step pages as a path of blocks', () => {
    const structure = extractStructure({ title: '路径', content: ['第一步', '第二步', '第三步'] });
    expect(structure.kind).toBe('steps');
    expect(structure.count).toBe(3);
  });

  it('rotates the layout so consecutive pages are composed differently', () => {
    const layouts = [];
    for (let index = 0; index < 4; index += 1) {
      layouts.push(selectComposition({ page: { title: `页 ${index}`, content: [] }, index, topic: '主题', seed: 'x' }).layout);
    }
    expect(new Set(layouts).size).toBe(4);
  });

  it('moves the icon badge so it is not the same circle on every page', () => {
    const first = selectComposition({ page: { title: 'A', content: [] }, index: 0, topic: '主题', seed: 'a' });
    const second = selectComposition({ page: { title: 'B', content: [] }, index: 1, topic: '主题', seed: 'a' });
    expect(`${first.badge.x},${first.badge.y},${first.badge.shape}`).not.toBe(`${second.badge.x},${second.badge.y},${second.badge.shape}`);
    const squircle = renderIconBadge(100, 100, 36, 'rocket', { frameInk: '1A2230', deepA: '0B1220', hot: '38BDF8' }, { shape: 'squircle' });
    expect(squircle).toContain('<rect');
  });

  it('matches ASCII icon keywords on word boundaries only', () => {
    expect(selectIconId({ title: '邮件营销流程', content: ['email 与 detail 字段'] }, 'spark')).not.toBe('cpu');
    expect(selectIconId({ title: 'AI 算力引擎', content: [] }, 'spark')).toBe('cpu');
  });

  it('gives the cover a skyline variant so it is not always a sphere', () => {
    const variants = new Set();
    for (let i = 0; i < 12; i += 1) {
      variants.add(buildVisualSvg({ theme: THEMES.corporate, motif: 'horizon', seed: `horizon-${i}` }));
    }
    expect(variants.size).toBeGreaterThanOrEqual(3);
  });

  it('quotes the cover title once and never adds a second topic chip', () => {
    const cover = buildVisualHtml({
      theme: THEMES.corporate,
      page: { title: '2026 AI 营销增长白皮书', summary: '', content: [] },
      index: 0,
      topic: 'AI 营销增长',
      style: 'auto',
      suppressTopicChip: true
    });
    expect(cover.html).toContain('2026 AI 营销增长白皮书');
    // The cover quotes its title exactly once (no second topic chip).
    expect((cover.html.match(/2026 AI 营销增长白皮书/g) || []).length).toBe(1);
    expect((cover.html.match(/乡村|AI 营销增长白皮书<\/text>/g) || []).length).toBe(1);
  });

  it('keeps the topic out of the artwork but keeps the page title caption', () => {
    const toc = buildVisualHtml({
      theme: THEMES.corporate,
      page: { title: '目录', summary: '', content: [] },
      index: 1,
      topic: '乡村小学数字素养课程',
      style: 'auto',
      role: 'toc'
    });
    expect(toc.html).toContain('目录');
    expect(toc.html).not.toContain('乡村小学数字素养课程');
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
