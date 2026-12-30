import { describe, it, expect } from 'vitest';
import {
  sectionNumberFromTitle,
  stripSectionPrefix,
  parseChartRow,
  parseChartSeries,
  detectChartKind,
  parseTable,
  parseSteps,
  parseCompare,
  splitPointPrefix,
  parseTimeline,
  parseLayerStack,
  parseBento,
  parseFunnel,
  buildTocEntries,
  buildFallbackNotes
} from '../src/main/slide-content.js';

describe('section helpers', () => {
  it('extracts section numbers from Chinese and English titles', () => {
    expect(sectionNumberFromTitle('第二部分 实践展望')).toBe(2);
    expect(sectionNumberFromTitle('第十二章 总结')).toBe(12);
    expect(sectionNumberFromTitle('第十一部分 附录')).toBe(11);
    expect(sectionNumberFromTitle('Part 3 Overview')).toBe(3);
    expect(sectionNumberFromTitle('Chapter 4')).toBe(4);
    expect(sectionNumberFromTitle('普通标题')).toBeNull();
  });

  it('strips section prefixes for table-of-contents cards', () => {
    expect(stripSectionPrefix('第一部分 时代背景')).toBe('时代背景');
    expect(stripSectionPrefix('第三章：落地方案')).toBe('落地方案');
    expect(stripSectionPrefix('第一部分')).toBe('第一部分');
  });
});

describe('chart series parsing', () => {
  it('parses label|value rows with consistent units', () => {
    expect(parseChartRow('课前备课|85%')).toEqual({ label: '课前备课', value: 85, unit: '%' });
    expect(parseChartRow('覆盖人次｜120万')).toEqual({ label: '覆盖人次', value: 120, unit: '万' });
    expect(parseChartRow('满意度|88')).toEqual({ label: '满意度', value: 88, unit: '' });
  });

  it('rejects prose, years and metric-first rows', () => {
    expect(parseChartRow('说明：2024')).toBeNull();
    expect(parseChartRow('错误数据|abc')).toBeNull();
    expect(parseChartRow('85%|教师备课效率提升')).toBeNull();
  });

  it('computes summary statistics for valid series', () => {
    const series = parseChartSeries(['课前备课|85%', '课后批改|70%', '学情分析|60%']);
    expect(series).not.toBeNull();
    expect(series.labels).toEqual(['课前备课', '课后批改', '学情分析']);
    expect(series.values).toEqual([85, 70, 60]);
    expect(series.unit).toBe('%');
    expect(series.maxValue).toBe(85);
    expect(series.maxIndex).toBe(0);
    expect(series.minValue).toBe(60);
    expect(series.minIndex).toBe(2);
    expect(series.total).toBe(215);
    expect(series.average).toBeCloseTo(71.6667, 3);
  });

  it('rejects mixed units, too few rows and flat zero series', () => {
    expect(parseChartSeries(['A|85%', 'B|70万', 'C|60%'])).toBeNull();
    expect(parseChartSeries(['A|85%', 'B|70%'])).toBeNull();
    expect(parseChartSeries(['A|0%', 'B|0%', 'C|0%'])).toBeNull();
    expect(parseChartSeries(['A|85%', 'B|70%', '普通文本'])).toBeNull();
  });

  it('gives the table columns a share that follows the content', () => {
    const uneven = parseTable(['名称|说明', '甲|这是一段很长的说明文字，用来占满整个单元格', '乙|短']);
    expect(uneven.colWidths[1]).toBeGreaterThan(uneven.colWidths[0]);
    const even = parseTable(['名称|说明', '甲|乙', '丙|丁']);
    expect(Math.abs(even.colWidths[0] - even.colWidths[1])).toBeLessThan(1);
    for (const rows of [['区域|收入|占比', '华东|120|42%'], ['区域|收入|占比|同比', '华东|120|42%|18%']]) {
      const table = parseTable(rows);
      const total = table.colWidths.reduce((sum, value) => sum + value, 0);
      expect(Math.abs(total - 100)).toBeLessThan(0.05);
    }
  });

  it('counts a Chinese character as two columns', () => {
    const table = parseTable(['名称|说明', '甲|中文说明文字', '乙|短']);
    expect(table.colWidths[1]).toBeGreaterThan(table.colWidths[0]);
  });

  it('chooses line or pie variants from the page title', () => {
    expect(detectChartKind('近五年的增长趋势')).toBe('line');
    expect(detectChartKind('营收走势一览')).toBe('line');
    expect(detectChartKind('收入构成占比')).toBe('pie');
    expect(detectChartKind('客户份额分布')).toBe('pie');
    expect(detectChartKind('市场洞察')).toBe('bar');
    expect(detectChartKind('')).toBe('bar');
  });

  it('picks the ring and the filled area from the page title', () => {
    expect(detectChartKind('渠道占比环形图')).toBe('doughnut');
    expect(detectChartKind('用户留存 donut')).toBe('doughnut');
    expect(detectChartKind('增长趋势面积图')).toBe('area');
    expect(detectChartKind('revenue trend area')).toBe('area');
    // A ring wins over a pie, a pie over an area, an area over a line.
    expect(detectChartKind('占比趋势环形面积')).toBe('doughnut');
    expect(detectChartKind('占比趋势')).toBe('pie');
    expect(detectChartKind('增长趋势')).toBe('line');
  });
});

describe('table parsing', () => {
  it('parses pipe-separated rows with a header row', () => {
    expect(parseTable(['维度|现状|目标', '成本|偏高|可控', '交付|手工|自动化'])).toMatchObject({
      header: ['维度', '现状', '目标'],
      columns: 3,
      rows: [['成本', '偏高', '可控'], ['交付', '手工', '自动化']]
    });
  });

  it('accepts full-width pipes and trims cells', () => {
    expect(parseTable(['指标 ｜ 数值', ' 营收 ｜ 120 '])).toMatchObject({
      header: ['指标', '数值'],
      columns: 2,
      rows: [['营收', '120']]
    });
  });

  it('rejects mismatched columns, empty cells and out-of-range shapes', () => {
    expect(parseTable(['A|B|C', 'A|B'])).toBeNull();
    expect(parseTable(['A|B', 'x|'])).toBeNull();
    expect(parseTable(['A|B|C|D|E|F', '1|2|3|4|5|6'])).toBeNull();
    expect(parseTable(['single cell'])).toBeNull();
    expect(parseTable(['A|1', ...Array.from({ length: 7 }, () => 'B|2')])).toBeNull();
  });
});

describe('step roadmap parsing', () => {
  it('splits label, title and body from staged items', () => {
    const steps = parseSteps([
      '第一阶段 试点验证：选取 2–3 个学科跑通流程',
      '第二阶段 全面培训：覆盖全体教师并沉淀模板',
      '第三阶段 常态运营：建立月度复盘机制'
    ]);
    expect(steps).toEqual([
      { label: '第一阶段', title: '试点验证', body: '选取 2–3 个学科跑通流程' },
      { label: '第二阶段', title: '全面培训', body: '覆盖全体教师并沉淀模板' },
      { label: '第三阶段', title: '常态运营', body: '建立月度复盘机制' }
    ]);
  });

  it('keeps the stage label as title when there is no short heading', () => {
    const steps = parseSteps([
      'Step 1: 调研访谈与需求确认',
      'Step 2: 方案设计与原型验证',
      'Step 3: 全面上线与持续迭代'
    ]);
    expect(steps[0]).toEqual({ label: 'Step 1', title: 'Step 1', body: '调研访谈与需求确认' });
  });

  it('requires 3 to 5 consistently prefixed items', () => {
    expect(parseSteps(['第一阶段：试点', '第二阶段：推广'])).toBeNull();
    expect(parseSteps(['第一阶段：试点', '第二阶段：推广', '普通要点'])).toBeNull();
  });
});

describe('comparison parsing', () => {
  it('builds two panels from headed items', () => {
    const panels = parseCompare({ title: '落地方式' }, [
      '传统备课：依赖个人经验，重复劳动多',
      '智能备课：自动生成教案，教师二次打磨'
    ]);
    expect(panels).toEqual([
      { heading: '传统备课', body: '依赖个人经验，重复劳动多' },
      { heading: '智能备课', body: '自动生成教案，教师二次打磨' }
    ]);
  });

  it('falls back to a keyword title with plain items', () => {
    const panels = parseCompare({ title: '两种模式 VS' }, ['个人经验驱动', '数据智能驱动']);
    expect(panels).toEqual([
      { heading: '方案 A', body: '个人经验驱动' },
      { heading: '方案 B', body: '数据智能驱动' }
    ]);
  });

  it('ignores non-pair content', () => {
    expect(parseCompare({ title: '要点' }, ['甲', '乙', '丙'])).toBeNull();
    expect(parseCompare({ title: '要点' }, ['个人经验驱动', '数据智能驱动'])).toBeNull();
  });
});

describe('point prefix splitting', () => {
  it('splits a short lead-in label from the explanation', () => {
    expect(splitPointPrefix('环境割裂：仅支持单一系统，异构站点无法统一纳管')).toEqual({
      prefix: '环境割裂', separator: '：', detail: '仅支持单一系统，异构站点无法统一纳管', hasPrefix: true
    });
    expect(splitPointPrefix('Cost: high but controllable')).toEqual({
      prefix: 'Cost', separator: ':', detail: 'high but controllable', hasPrefix: true
    });
  });

  it('leaves prose, urls, times and long prefixes untouched', () => {
    expect(splitPointPrefix('没有冒号的普通要点')).toEqual({
      prefix: '', separator: '', detail: '没有冒号的普通要点', hasPrefix: false
    });
    expect(splitPointPrefix('https://example.com/path').hasPrefix).toBe(false);
    expect(splitPointPrefix('10:30 开始签到').hasPrefix).toBe(false);
    expect(splitPointPrefix('这是一段明显超过十四个字长度上限的前缀标签：说明').hasPrefix).toBe(false);
    expect(splitPointPrefix('环境割裂：').hasPrefix).toBe(false);
    expect(splitPointPrefix('').hasPrefix).toBe(false);
  });
});

describe('semantic layouts', () => {
  it('parses timeline points from time-labelled items', () => {
    const timeline = parseTimeline(['2024年：完成单校试点', '2025年：推广到全区学校', '2026年：形成常态机制']);
    expect(timeline.map((point) => point.label)).toEqual(['2024年', '2025年', '2026年']);
    expect(timeline[1].body).toBe('推广到全区学校');
    expect(parseTimeline(['短期：先稳住基本盘', '长期：重塑组织能力'])).toHaveLength(2);
    expect(parseTimeline(['环境割裂：系统难以打通', '数据分散：口径不统一'])).toBeNull();
    expect(parseTimeline(['2024年：只有一条'])).toBeNull();
  });

  it('parses layer stack bands from architecture pages', () => {
    const items = ['应用层：面向教师的课堂工具', '服务层：备课与批改能力', '数据层：学情数据统一治理'];
    const layers = parseLayerStack({ title: '技术架构分层' }, items);
    expect(layers.map((layer) => layer.label)).toEqual(['应用层', '服务层', '数据层']);
    expect(layers[2].body).toBe('学情数据统一治理');
    expect(parseLayerStack({ title: '整体方案' }, items)).toHaveLength(3);
    expect(parseLayerStack({ title: '整体方案' }, ['备课：自动生成教案', '批改：自动识别错题'])).toBeNull();
  });

  it('parses asymmetric bento cards only for four or five labelled items', () => {
    const items = [
      '课堂：实时互动与即时反馈',
      '作业：分层布置与自动批改',
      '评价：过程数据自动沉淀',
      '教研：跨校资源持续共享'
    ];
    const cards = parseBento(items);
    expect(cards).toHaveLength(4);
    expect(cards[0]).toMatchObject({ prefix: '课堂', detail: '实时互动与即时反馈', hasPrefix: true });
    expect(parseBento(items.slice(0, 3))).toBeNull();
    expect(parseBento([...items.slice(0, 3), '没有标签的普通要点'])).toBeNull();
  });

  it('parses funnel and pyramid chart series from keyword titles', () => {
    const funnel = parseFunnel({ title: '招新转化漏斗' }, ['报名|1000', '面试|420', '录取|120']);
    expect(funnel).toMatchObject({ labels: ['报名', '面试', '录取'], values: [1000, 420, 120], variant: 'funnel' });
    const pyramid = parseFunnel({ title: '能力金字塔' }, ['入门|120', '进阶|420', '专家|1000']);
    expect(pyramid.variant).toBe('pyramid');
    const zigzag = parseFunnel({ title: '转化漏斗' }, ['报名|100', '面试|420', '录取|120']);
    expect(zigzag).toBeNull();
    expect(parseFunnel({ title: '各环节人数' }, ['报名|1000', '面试|420', '录取|120'])).toBeNull();
  });
});

describe('table-of-contents entries', () => {
  const base = [
    { title: '封面' },
    { title: '目录' },
    { title: '第一部分 时代背景', content: [] },
    { title: '政策驱动', content: ['a', 'b'] },
    { title: '第二部分 实践路径', content: [] },
    { title: '落地步骤', content: ['a', 'b'] }
  ];

  it('uses stripped section titles when chapters exist', () => {
    expect(buildTocEntries(base)).toEqual([
      { index: 1, title: '时代背景' },
      { index: 2, title: '实践路径' }
    ]);
  });

  it('falls back to page titles (max 8) when there are no chapters', () => {
    const pages = [{ title: '封面' }, { title: '目录' }];
    for (let i = 1; i <= 10; i += 1) pages.push({ title: `页面 ${i}` });
    const entries = buildTocEntries(pages);
    expect(entries).toHaveLength(8);
    expect(entries[0]).toEqual({ index: 1, title: '页面 1' });
  });

  it('handles empty outlines', () => {
    expect(buildTocEntries([])).toEqual([]);
    expect(buildTocEntries(null)).toEqual([]);
  });
});

describe('fallback presenter notes', () => {
  it('composes readable notes per slide kind', () => {
    const page = { title: '核心场景', content: ['要点一', '要点二'] };
    expect(buildFallbackNotes(page, 'content')).toBe('核心场景\n1. 要点一\n2. 要点二');
    expect(buildFallbackNotes({ title: '大标题', content: ['副标题'] }, 'cover')).toBe('大标题\n副标题');
    expect(buildFallbackNotes({ content: ['章节一', '章节二'] }, 'toc')).toBe('本次分享包含以下内容：\n1. 章节一\n2. 章节二');
    expect(buildFallbackNotes({}, 'closing')).toBe('结尾页：感谢聆听，欢迎交流与提问。');
  });
});
