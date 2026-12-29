// Human-readable theme guidance shared by the AI theme picker prompt and the
// project skill docs. Keeps `themes.js` limited to visual tokens.
const { THEMES } = require('./themes');

const THEME_MOODS = {
  corporate: '通用商务、稳重可信，适合企业汇报与解决方案',
  midnight: '深邃理性、科技感强，适合战略规划与科技发布',
  emerald: '沉稳专业、带自然气息，适合可持续发展与公共事务',
  forest: '生态自然、健康稳健，适合环保、农业与教育',
  minimal: '黑白极简、设计感强，适合创意、品牌与设计评审',
  nordic: '冷静克制的高级灰，适合极简风格与建筑设计',
  peach: '温暖亲和、有亲和力，适合消费、生活方式与用户洞察',
  lavender: '柔和优雅、富有创意，适合品牌营销与文创',
  gradient: '年轻活力、科技潮酷，适合互联网产品与发布会',
  sunset: '热情明亮、行动力强，适合营销动员与增长主题',
  ocean: '清新开阔、专业亲和，适合教育、医疗与公益',
  coral: '热烈醒目、能量感强，适合促销、警示与重点强调',
  gold: '典雅高端、庆典质感，适合年度汇报与品牌盛典',
  burgundy: '深沉典雅、有文化底蕴，适合高端品牌与文化主题',
  slate: '冷峻克制、工程气质，适合技术与架构方案',
  teal: '清爽科技、专业灵动，适合产品与技术分享',
  mango: '明快活力、温暖醒目，适合创意与年轻化主题',
  violet: '神秘优雅、想象力强，适合 AI 与创意科技',
  mint: '清新健康、轻松友好，适合医疗健康与生活方式'
};

function listThemeGuides() {
  return Object.keys(THEMES).map((id) => ({
    id,
    name: THEMES[id].name,
    mood: THEME_MOODS[id] || ''
  }));
}

function describeThemeGuides() {
  return listThemeGuides()
    .map((guide) => `- ${guide.id}（${guide.name}）：${guide.mood}`)
    .join('\n');
}

module.exports = { THEME_MOODS, listThemeGuides, describeThemeGuides };
