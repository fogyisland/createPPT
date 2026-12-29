import { describe, it, expect } from 'vitest';
import { THEMES, createCustomTheme, isValidHexColor, resolveTheme } from '../src/main/themes.js';
import { selectContentLayout, supportsImageLayout, parseMetric, normalizeItems } from '../src/main/slide-layouts.js';
import { fitFontSize, estimateTextHeight, imageFrameWidth } from '../src/main/slide-kit.js';

describe('theme design tokens', () => {
  const contrast = (a, b) => {
    const lum = (hex) => {
      const n = parseInt(hex, 16);
      const channels = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    };
    const la = lum(a);
    const lb = lum(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  };

  it('exposes 19 themes with a complete token set', () => {
    const ids = Object.keys(THEMES);
    expect(ids.length).toBe(19);
    for (const id of ids) {
      const t = THEMES[id];
      for (const key of ['primary', 'secondary', 'accent', 'accentOnLight', 'accentOnPrimary', 'bg', 'surface', 'line', 'ink', 'muted', 'primaryText', 'onPrimary']) {
        expect(t[key], `${id}.${key}`).toBeTruthy();
      }
    }
  });

  it('keeps muted text at AA contrast against the page background', () => {
    for (const theme of Object.values(THEMES)) {
      expect(contrast(theme.muted, theme.bg), theme.id).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps large highlight numbers readable against the page background', () => {
    for (const theme of Object.values(THEMES)) {
      expect(contrast(theme.primaryText, theme.bg), theme.id).toBeGreaterThanOrEqual(3.0);
    }
  });

  it('picks a readable on-color for every filled panel', () => {
    for (const theme of Object.values(THEMES)) {
      expect(contrast(theme.onPrimary, theme.primary), theme.id).toBeGreaterThanOrEqual(3.5);
    }
  });

  it('keeps decorative accents visible on filled panels and light surfaces', () => {
    for (const theme of Object.values(THEMES)) {
      expect(contrast(theme.accentOnPrimary, theme.primary), `${theme.id} onPrimary`).toBeGreaterThanOrEqual(2.1);
      expect(contrast(theme.accentOnLight, theme.surface), `${theme.id} onLight`).toBeGreaterThanOrEqual(2.4);
    }
  });

  it('derives a contrast-safe custom theme from any brand color', () => {
    for (const hex of ['1E88E5', '#E53935', 'F9A825', '000000', 'FFFFFF', '7B1FA2']) {
      const theme = createCustomTheme(hex);
      expect(theme.id).toBe('custom');
      expect(contrast(theme.muted, theme.bg), `${hex} muted`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(theme.primaryText, theme.bg), `${hex} primaryText`).toBeGreaterThanOrEqual(3.0);
      expect(contrast(theme.onPrimary, theme.primary), `${hex} onPrimary`).toBeGreaterThanOrEqual(3.5);
      expect(contrast(theme.accentOnPrimary, theme.primary), `${hex} accentOnPrimary`).toBeGreaterThanOrEqual(2.1);
      expect(contrast(theme.accentOnLight, theme.surface), `${hex} accentOnLight`).toBeGreaterThanOrEqual(2.4);
    }
    expect(createCustomTheme('#1e88e5').primary).toBe('1E88E5');
  });

  it('validates brand colors and resolves the custom theme safely', () => {
    expect(isValidHexColor('#1E88E5')).toBe(true);
    expect(isValidHexColor('1E88E5')).toBe(true);
    expect(isValidHexColor('#12345')).toBe(false);
    expect(isValidHexColor('blue')).toBe(false);
    expect(() => createCustomTheme('not-a-color')).toThrow('品牌色格式不正确');
    expect(resolveTheme('custom', '1E88E5').primary).toBe('1E88E5');
    expect(resolveTheme('custom', '')).toBe(THEMES.corporate);
    expect(resolveTheme('unknown-theme')).toBe(THEMES.corporate);
    expect(resolveTheme('ocean')).toBe(THEMES.ocean);
  });
});

describe('content layout selection', () => {
  const page = (title, content) => ({ title, content });

  it('uses the image layout on plain copy pages when an image is available', () => {
    expect(selectContentLayout(page('图文', ['要点一', '要点二']), ['要点一', '要点二'], true)).toBe('image');
    expect(supportsImageLayout(page('图文', ['要点一', '要点二']), ['要点一', '要点二'])).toBe(true);
  });

  it('keeps structured data layouts even when an image is available', () => {
    const metrics = ['85%|学生成绩提升', '3.5倍|备课效率提升', '120万|覆盖学习人次'];
    expect(selectContentLayout(page('关键数据', metrics), metrics, true)).toBe('stats');
    expect(supportsImageLayout(page('关键数据', metrics), metrics)).toBe(false);

    const chart = ['课前备课|85%', '课后批改|70%', '学情分析|60%'];
    expect(selectContentLayout(page('应用环节渗透率', chart), chart, true)).toBe('chart');
    expect(supportsImageLayout(page('应用环节渗透率', chart), chart)).toBe(false);

    const table = ['维度|现状|目标', '成本|高|可控', '周期|一月|两周'];
    expect(selectContentLayout(page('方案对比表', table), table, true)).toBe('table');
    expect(supportsImageLayout(page('方案对比表', table), table)).toBe(false);

    const steps = ['第一阶段 调研：访谈门店', '第二阶段 试点：小范围验证', '第三阶段 推广：全国复制'];
    expect(selectContentLayout(page('三步走落地路径', steps), steps, true)).toBe('steps');
    expect(supportsImageLayout(page('三步走落地路径', steps), steps)).toBe(false);

    const compare = ['自建：成本高但可控', '采购：上线快但定制弱'];
    expect(selectContentLayout(page('两种方案对比', compare), compare, true)).toBe('compare');
    expect(supportsImageLayout(page('两种方案对比', compare), compare)).toBe(false);
  });

  it('reports chapter dividers as not supporting illustrations', () => {
    const section = page('第一部分 建设背景', []);
    expect(selectContentLayout(section, [], true)).toBe('section');
    expect(supportsImageLayout(section, [])).toBe(false);
  });

  it('detects metric grids', () => {
    expect(parseMetric('85%|学生成绩提升')).toEqual({ value: '85%', label: '学生成绩提升' });
    expect(parseMetric('3.5倍 备课效率提升')).toEqual({ value: '3.5倍', label: '备课效率提升' });
    expect(parseMetric('120万+|覆盖学习人次')).toEqual({ value: '120万+', label: '覆盖学习人次' });
    const items = ['85%|学生成绩提升', '3.5倍|备课效率提升', '120万|覆盖学习人次'];
    expect(selectContentLayout(page('关键数据', items), items, false)).toBe('stats');
  });

  it('uses statement slides for a single substantial idea', () => {
    expect(selectContentLayout(page('核心判断', ['人机协同正在成为教学新常态']), ['人机协同正在成为教学新常态'], false)).toBe('statement');
  });

  it('uses cards for two or three concise points', () => {
    const items = ['智能备课与课件生成', '自适应学习路径推荐', '作业批改与学情分析'];
    expect(selectContentLayout(page('核心应用场景', items), items, false)).toBe('cards');
  });

  it('falls back to editorial bullet rows for longer lists', () => {
    const items = [
      '第一条非常长的要点内容，用来测试列表版式的自动选择逻辑在长文本情况下是否能够正确回退到列表布局',
      '第二条同样很长的要点内容，需要占据较多横向空间，避免被误判为适合卡片的三段式短句'
    ];
    expect(selectContentLayout(page('落地挑战', items), items, false)).toBe('bullets');
  });

  it('uses a section slide for a chapter title with no extra points', () => {
    expect(selectContentLayout(page('第一部分 建设背景', []), [], false)).toBe('section');
  });

  it('picks the native chart layout for same-unit numeric pairs', () => {
    const items = ['课前备课|85%', '课后批改|70%', '学情分析|60%'];
    expect(selectContentLayout(page('应用环节渗透率', items), items, false)).toBe('chart');
  });

  it('picks the step roadmap for staged items', () => {
    const items = [
      '第一阶段 试点验证：选取 2–3 个学科跑通流程',
      '第二阶段 全面培训：覆盖全体教师并沉淀模板',
      '第三阶段 常态运营：建立月度复盘机制'
    ];
    expect(selectContentLayout(page('三阶段落地路径', items), items, false)).toBe('steps');
  });

  it('picks semantic layouts for timeline, layered architecture and bento content', () => {
    const timeline = ['2024年：完成单校试点', '2025年：推广到全区学校', '2026年：形成常态机制'];
    expect(selectContentLayout(page('关键里程碑', timeline), timeline, true)).toBe('timeline_horizontal');
    expect(supportsImageLayout(page('关键里程碑', timeline), timeline)).toBe(false);

    const layers = ['应用层：面向教师的课堂工具', '服务层：备课与批改能力', '数据层：学情数据统一治理'];
    expect(selectContentLayout(page('技术架构分层', layers), layers, true)).toBe('layer_stack');
    expect(supportsImageLayout(page('技术架构分层', layers), layers)).toBe(false);

    const bento = ['课堂：实时互动与即时反馈', '作业：分层布置与自动批改', '评价：过程数据自动沉淀', '教研：跨校资源持续共享'];
    expect(selectContentLayout(page('四类核心场景', bento), bento, true)).toBe('bento_asymmetric');
    expect(supportsImageLayout(page('四类核心场景', bento), bento)).toBe(false);
  });

  it('picks the funnel layout for keyword-titled descending numeric series', () => {
    const items = ['报名|1000', '面试|420', '录取|120'];
    expect(selectContentLayout(page('招新转化漏斗', items), items, false)).toBe('funnel');
    expect(selectContentLayout(page('各环节人数', items), items, false)).toBe('chart');
  });

  it('picks the comparison layout for two headed panels', () => {
    const items = ['传统备课：依赖个人经验，重复劳动多', '智能备课：自动生成教案，教师二次打磨'];
    expect(selectContentLayout(page('备课模式对比', items), items, false)).toBe('compare');
  });
});

describe('illustration frame ratio', () => {
  it('keeps every image frame on the canonical 5:6 canvas ratio', () => {
    const slideHeight = 5.625;
    const frameWidth = imageFrameWidth(slideHeight);
    expect(frameWidth).toBeCloseTo(4.6875, 4);
    expect(frameWidth / slideHeight).toBeCloseTo(1000 / 1200, 6);
    expect(10 - frameWidth).toBeCloseTo(5.3125, 4);
  });
});

describe('CJK-aware text fitting', () => {
  it('estimates taller boxes for CJK paragraphs than for short labels', () => {
    const longText = '这是一段用于测试自动适配字号的中文长段落，需要在固定宽度内换成多行显示。';
    const shortText = '短标签';
    expect(estimateTextHeight(longText, 16, 3.0, 1.2)).toBeGreaterThan(0.8);
    expect(estimateTextHeight(shortText, 16, 3.0, 1.2)).toBeLessThan(0.5);
  });

  it('shrinks oversized text until it fits and never drops below the minimum', () => {
    const text = '这是一段较长的中文文本，用于验证字号会随着内容长度逐步收缩，直到高度满足文本框限制。'.repeat(2);
    const fitted = fitFontSize(text, { width: 3.2, height: 1.6, fontSize: 18, minSize: 11, lineSpacing: 1.2 });
    expect(fitted).toBeLessThan(18);
    expect(fitted).toBeGreaterThanOrEqual(11);
    expect(estimateTextHeight(text, fitted, 3.2, 1.2)).toBeLessThanOrEqual(1.62);
    const extreme = '超长文本'.repeat(200);
    expect(fitFontSize(extreme, { width: 1, height: 0.5, fontSize: 18, minSize: 11 })).toBe(11);
    expect(fitFontSize('短句', { width: 6, height: 1, fontSize: 20, minSize: 11 })).toBe(20);
  });
});

describe('item normalization', () => {
  it('strips list numbering while preserving decimal metrics', () => {
    expect(normalizeItems(['3. 要点一', '(2) 要点二', '三、要点三', '- 要点四']))
      .toEqual(['要点一', '要点二', '要点三', '要点四']);
    expect(normalizeItems(['3.2倍 批改效率提升', '01 现状与挑战', '45% 满意度']))
      .toEqual(['3.2倍 批改效率提升', '01 现状与挑战', '45% 满意度']);
  });

  it('keeps parsed decimal metrics intact after normalization', () => {
    const [metric] = normalizeItems(['3.2倍 批改效率提升']).map(parseMetric);
    expect(metric).toEqual({ value: '3.2倍', label: '批改效率提升' });
  });
});
