import { describe, it, expect } from 'vitest';
import { buildPreviewModel } from '../src/main/slide-preview.js';
import { selectContentLayout } from '../src/main/slide-layouts.js';
import { buildTocEntries } from '../src/main/slide-content.js';

const COVER = { title: '封面', content: ['用数据讲清楚增长'] };
const TOC = { title: '目录', content: [] };

function deck(pages, title = '测试演示') {
  return {
    title,
    outline: pages.map((page, index) => ({ page: index + 1, ...page }))
  };
}

describe('buildPreviewModel', () => {
  it('mirrors the builder slide order, numbering and cover meta', () => {
    const content = deck([
      COVER,
      TOC,
      { title: '第一部分 现状', content: ['一句话判断的副标题'] },
      { title: '市场保持高速增长', content: ['要点一', '要点二'] }
    ]);
    const year = String(new Date().getFullYear());
    const model = buildPreviewModel({ content, themeId: 'ocean', topic: '人工智能' });

    expect(model.total).toBe(5);
    expect(model.slides.map((slide) => slide.kind)).toEqual(['cover', 'toc', 'content', 'content', 'closing']);
    expect(model.slides.map((slide) => slide.pageNum)).toEqual([1, 2, 3, 4, 5]);
    expect(model.slides.every((slide) => slide.total === 5 && slide.deckTitle === '测试演示')).toBe(true);
    expect(model.slides[0]).toMatchObject({
      outlineIndex: 0,
      title: '测试演示',
      subtitle: '用数据讲清楚增长',
      meta: `人工智能 · ${year}`
    });
    expect(model.slides[1].items).toEqual(buildTocEntries(content.outline));
    expect(model.slides[2]).toMatchObject({
      outlineIndex: 2,
      layout: 'section',
      sectionNumber: 1,
      subtitle: '一句话判断的副标题'
    });
    expect(model.slides[4]).toMatchObject({ title: 'Thanks', subtitle: '感谢聆听，欢迎交流与提问' });
    expect(model.theme.id).toBe('ocean');
  });

  it('falls back to the topic and year when the cover has no distinct context', () => {
    const model = buildPreviewModel({ content: deck([{ title: '封面', content: [] }]), themeId: 'corporate', topic: '测试演示' });
    const year = String(new Date().getFullYear());
    expect(model.total).toBe(2);
    expect(model.slides.map((slide) => slide.kind)).toEqual(['cover', 'closing']);
    expect(model.slides[0].subtitle).toBe('测试演示');
    expect(model.slides[0].meta).toBe(year);
  });

  it('renders page 2 as content instead of forcing a TOC when page 2 is not a directory', () => {
    const content = deck([
      COVER,
      { title: '执行摘要：Q3 营收同比增长 35%', summary: '核心结论先行', content: ['35%|营收增长', '12%|成本下降'] },
      { title: '下阶段聚焦高毛利产品线', content: ['要点一', '要点二'] }
    ]);
    const model = buildPreviewModel({ content, themeId: 'corporate', topic: '经营汇报' });
    expect(model.slides.map((slide) => slide.kind)).toEqual(['cover', 'content', 'content', 'closing']);
    expect(model.slides[1]).toMatchObject({
      outlineIndex: 1,
      pageNum: 2,
      layout: 'stats'
    });
  });

  it('returns an empty model when the outline is missing', () => {
    const model = buildPreviewModel({ content: null, themeId: 'not-a-theme' });
    expect(model).toMatchObject({ total: 0, slides: [], deckTitle: '' });
    expect(model.theme.id).toBe('corporate');
  });

  it('derives the same layout descriptors as selectContentLayout', () => {
    const outline = [
      { title: '市场保持高速增长', content: ['华东|120', '华南|80', '华北|60'] },
      { title: '核心指标全面改善', content: ['92%|客户留存', '3.5倍|效率提升', '18个|新增城市'] },
      { title: '三步走落地路径', content: ['第一阶段 调研：访谈门店', '第二阶段 试点：小范围验证', '第三阶段 推广：全国复制'] },
      { title: '两种方案对比', content: ['自建：成本高但可控', '采购：上线快但定制弱'] },
      { title: '一句金句概括全局', content: ['把复杂留给自己，把简单交给用户，让每一次演示都成为决策加速器'] }
    ];
    const content = deck([COVER, TOC, ...outline]);
    const model = buildPreviewModel({ content, themeId: 'corporate' });
    const slides = model.slides.filter((slide) => slide.kind === 'content');

    expect(slides.map((slide) => slide.layout)).toEqual(['line', 'stats', 'steps', 'compare', 'statement']);
    slides.forEach((slide) => {
      const rawPage = content.outline[slide.outlineIndex];
      expect(slide.layout).toBe(selectContentLayout(rawPage, rawPage.content, false));
    });
    const [chart, stats, steps, compare] = slides;
    expect(chart.series).toMatchObject({
      labels: ['华东', '华南', '华北'],
      values: [120, 80, 60],
      unit: '',
      maxValue: 120,
      minValue: 60
    });
    expect(stats.metrics).toEqual([
      { value: '92%', label: '客户留存' },
      { value: '3.5倍', label: '效率提升' },
      { value: '18个', label: '新增城市' }
    ]);
    expect(steps.steps.map((step) => step.label)).toEqual(['第一阶段', '第二阶段', '第三阶段']);
    expect(compare.panels).toEqual([
      { heading: '自建', body: '成本高但可控' },
      { heading: '采购', body: '上线快但定制弱' }
    ]);
  });

  it('prefers the section layout over an image and uses image only on content pages', () => {
    const content = deck([
      COVER,
      TOC,
      { title: '第一部分 现状', content: ['一句话判断的副标题'] },
      { title: '客户需求快速变化', content: ['要点一', '要点二'] }
    ]);
    const model = buildPreviewModel({ content, themeId: 'corporate', imageIndexes: [0, 2, 3] });
    const [section, contentSlide] = model.slides.filter((slide) => slide.kind === 'content');

    expect(section).toMatchObject({ layout: 'section', sectionNumber: 1, hasImage: true, imageSupported: false });
    expect(contentSlide).toMatchObject({ layout: 'image', hasImage: true, imageSupported: true });
    expect(contentSlide.layout).toBe(selectContentLayout(content.outline[3], ['要点一', '要点二'], true));
    expect(model.slides[0]).toMatchObject({ hasImage: true, imageSupported: true });
    expect(model.slides[1]).toMatchObject({ kind: 'toc', imageSupported: false });
  });

  it('flags metadata for structured pages so image generation can skip them', () => {
    const content = deck([
      COVER,
      TOC,
      { title: '第一部分 现状', content: ['一句话判断的副标题'] },
      { title: '核心指标', content: ['42% 留存率', '18% 转化率', '27% 复购率'] },
      { title: '客户需求快速变化', content: ['要点一', '要点二'] }
    ]);
    const model = buildPreviewModel({ content, themeId: 'corporate', imageIndexes: [3] });
    const [section, stats, plain] = model.slides.filter((slide) => slide.kind === 'content');

    expect(section.imageSupported).toBe(false);
    expect(stats).toMatchObject({ layout: 'stats', hasImage: true, imageSupported: false });
    expect(plain.imageSupported).toBe(true);
  });

  it('carries the key message summary into cover, section and content descriptors', () => {
    const content = deck([
      { title: '封面', summary: '用数据讲清楚增长', content: [] },
      TOC,
      { title: '第一部分 现状', summary: '本章回答增长从哪里来', content: ['一句话判断的副标题'] },
      { title: '市场保持高速增长', summary: '需求与供给同时改善推动增长', content: ['要点一', '要点二'] }
    ]);
    const model = buildPreviewModel({ content, themeId: 'corporate', topic: '人工智能' });
    expect(model.slides[0].subtitle).toBe('用数据讲清楚增长');
    expect(model.slides[2]).toMatchObject({
      layout: 'section',
      summary: '本章回答增长从哪里来',
      subtitle: '本章回答增长从哪里来',
      items: ['一句话判断的副标题']
    });
    expect(model.slides[3]).toMatchObject({ layout: 'bullets', summary: '需求与供给同时改善推动增长' });
  });

  it('carries split point prefixes for cards, bullets and image pages', () => {
    const content = deck([
      COVER,
      TOC,
      {
        title: '落地挑战',
        summary: '三类阻力需要在启动前化解',
        content: ['环境割裂：仅支持单一系统', '数据分散：口径不统一导致口径打架', '动力不足：缺少持续运营的激励机制']
      },
      {
        title: '推进原则',
        summary: '先试点再推广',
        content: [
          '小步快跑：每个季度选择一个学科验证一轮完整流程，跑通之后再逐步扩大试点范围',
          '以用促建：先让老师在真实课堂用起来，再根据使用反馈逐步补齐平台能力短板',
          '数据留痕：关键环节的操作与结果都自动沉淀下来，形成可追溯的改进依据'
        ]
      }
    ]);
    const model = buildPreviewModel({ content, themeId: 'corporate' });
    const [cards, bullets] = model.slides.filter((slide) => slide.kind === 'content');
    expect(cards.layout).toBe('cards');
    expect(cards.points[0]).toEqual({
      prefix: '环境割裂', separator: '：', detail: '仅支持单一系统', hasPrefix: true
    });
    expect(cards.points).toHaveLength(3);
    expect(bullets.layout).toBe('bullets');
    expect(bullets.points).toHaveLength(3);
    expect(bullets.points[1].prefix).toBe('以用促建');
  });

  it('resolves custom brand themes and unknown ids consistently', () => {
    const pages = [COVER, TOC, { title: '目标达成路径', content: ['要点一', '要点二'] }];
    const custom = buildPreviewModel({ content: deck(pages), themeId: 'custom', customPrimary: '#7C3AED' });
    expect(custom.theme.primary).toBe('7C3AED');
    expect(custom.slides[2]).toMatchObject({ layout: 'bullets', hasImage: false });
  });

  it('describes pie and table pages with their parsed data', () => {
    const content = deck([
      COVER,
      TOC,
      { title: '收入构成占比', content: ['硬件|50%', '软件|30%', '服务|20%'] },
      { title: '方案对比清单', content: ['维度|方案 A|方案 B', '成本|高|低', '周期|长|短'] }
    ]);
    const model = buildPreviewModel({ content, themeId: 'corporate', topic: '年度经营' });
    const [pie, table] = model.slides.filter((slide) => slide.kind === 'content');
    expect(pie.layout).toBe('pie');
    expect(pie.series).toMatchObject({ labels: ['硬件', '软件', '服务'], values: [50, 30, 20], unit: '%' });
    expect(table.layout).toBe('table');
    expect(table.table).toMatchObject({
      header: ['维度', '方案 A', '方案 B'],
      columns: 3,
      rows: [['成本', '高', '低'], ['周期', '长', '短']]
    });
  });

  it('describes semantic layouts with their parsed points, layers, cards and funnel series', () => {
    const content = deck([
      COVER,
      TOC,
      { title: '关键里程碑', content: ['2024年：完成单校试点', '2025年：推广到全区学校', '2026年：形成常态机制'] },
      { title: '技术架构分层', content: ['应用层：面向教师的课堂工具', '服务层：备课与批改能力', '数据层：学情数据统一治理'] },
      {
        title: '四类核心场景',
        content: ['课堂：实时互动与即时反馈', '作业：分层布置与自动批改', '评价：过程数据自动沉淀', '教研：跨校资源持续共享']
      },
      { title: '招新转化漏斗', content: ['报名|1000', '面试|420', '录取|120'] }
    ]);
    const model = buildPreviewModel({ content, themeId: 'corporate' });
    const [timeline, layers, bento, funnel] = model.slides.filter((slide) => slide.kind === 'content');
    expect(timeline.layout).toBe('timeline_horizontal');
    expect(timeline.points.map((point) => point.label)).toEqual(['2024年', '2025年', '2026年']);
    expect(layers.layout).toBe('layer_stack');
    expect(layers.layers.map((layer) => layer.label)).toEqual(['应用层', '服务层', '数据层']);
    expect(bento.layout).toBe('bento_asymmetric');
    expect(bento.cards).toHaveLength(4);
    expect(bento.cards[0].prefix).toBe('课堂');
    expect(funnel.layout).toBe('funnel');
    expect(funnel.series).toMatchObject({ variant: 'funnel', maxValue: 1000 });
  });

  it('uses the bleed image variant only when the page has no key message', () => {
    const content = deck([
      COVER,
      TOC,
      { title: '图文页', content: ['现场走访记录', '教师访谈纪要', '课堂观察样本'] },
      { title: '图文页有摘要', summary: '核心结论写在标题下方', content: ['现场走访记录', '教师访谈纪要', '课堂观察样本'] }
    ]);
    const model = buildPreviewModel({ content, themeId: 'corporate', imageIndexes: [2, 3] });
    const [bleed, split] = model.slides.filter((slide) => slide.kind === 'content');
    expect(bleed.layout).toBe('image');
    expect(bleed.imageVariant).toBe('bleed');
    expect(split.layout).toBe('image');
    expect(split.imageVariant).toBe('split');
  });

  it('picks a deterministic poster cover variant and forces split when a cover image exists', () => {
    const content = deck([COVER, TOC, { title: '要点', content: ['要点一', '要点二'] }]);
    const plain = buildPreviewModel({ content, themeId: 'corporate' });
    expect(['split', 'bleed', 'band']).toContain(plain.slides[0].variant);
    const again = buildPreviewModel({ content, themeId: 'corporate' });
    expect(again.slides[0].variant).toBe(plain.slides[0].variant);
    const withImage = buildPreviewModel({ content, themeId: 'corporate', imageIndexes: [0] });
    expect(withImage.slides[0]).toMatchObject({ variant: 'split', hasImage: true });
  });

  it('localises layout labels for English decks while keeping explicit choices', () => {
    const content = deck([
      { title: 'Cover', content: ['A data-driven deck'] },
      { title: 'Contents', content: [] },
      { title: 'Key metrics', content: ['92%|retention', '3x|faster delivery'] }
    ]);
    const english = buildPreviewModel({ content, themeId: 'corporate', topic: 'Growth', language: 'en' });
    expect(english.theme.labels.tocTitle).toBe('Contents');
    expect(english.theme.labels.summaryLabel).toBe('Key message');
    expect(english.slides[english.slides.length - 1]).toMatchObject({
      title: 'Thanks',
      subtitle: 'Thank you for listening — questions are welcome'
    });

    const forcedZh = buildPreviewModel({ content, themeId: 'corporate', topic: 'Growth', language: 'zh' });
    expect(forcedZh.theme.labels.tocTitle).toBe('目录');
    expect(forcedZh.slides[forcedZh.slides.length - 1].title).toBe('Thanks');
  });

  it('auto-detects the deck language from the topic and title', () => {
    const zh = buildPreviewModel({ content: deck([COVER, TOC, { title: '关键指标', content: ['要点一', '要点二'] }]), topic: 'AI 增长' });
    expect(zh.theme.labels.closingTitle).toBe('Thanks');
    const enContent = {
      title: 'AI Growth',
      outline: [
        { page: 1, title: 'Cover', content: [] },
        { page: 2, title: 'Contents', content: [] },
        { page: 3, title: 'Overview', content: ['Point one', 'Point two'] }
      ]
    };
    const en = buildPreviewModel({ content: enContent, topic: 'AI Growth' });
    expect(en.theme.labels.closingTitle).toBe('Thanks');
    const zhExplicit = buildPreviewModel({ content: enContent, topic: 'AI Growth', language: 'zh' });
    expect(zhExplicit.theme.labels.closingTitle).toBe('Thanks');
  });

  it('applies palette and font overrides from an imported .pptx theme', () => {
    const pages = [COVER, TOC, { title: '品牌主题', content: ['要点一', '要点二'] }];
    const model = buildPreviewModel({
      content: deck(pages),
      themeId: 'custom',
      customPrimary: '123456',
      customTheme: { primary: '123456', secondary: '334455', bg: 'FAF7F0', text: '111111', font: 'Arial' }
    });
    expect(model.theme.primary).toBe('123456');
    expect(model.theme.secondary).toBe('334455');
    expect(model.theme.bg).toBe('FAF7F0');
    expect(model.theme.font).toBe('Arial');
    expect(model.theme.numFont).toBe('Arial');
  });
});
