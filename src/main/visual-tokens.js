// Shared primitives of the illustration engine: the canvas size, the
// motif catalogue, the style catalogue and the small text/hash helpers every
// other module needs. Kept apart from the drawing code so the style table and
// the motif list can be read without loading the whole engine.

const CANVAS_W = 1000;
const CANVAS_H = 1200;
// Every illustration is painted on this 5:6 portrait canvas, and every
// placement frame (cover panel, split / bleed column, preview pane) uses the
// same ratio, so `cover` cropping never cuts the artwork.
const CANVAS_ASPECT = CANVAS_W / CANVAS_H;
const DEEPEST = '#070B16';
const WHITE = '#FFFFFF';

const MOTIFS = [
  {
    id: 'network',
    label: '连接网络',
    hint: '连接、生态、协同、平台',
    keywords: ['生态', '协同', '连接', '网络', '平台', '合作', '团队', '系统', '互联', '智能']
  },
  {
    id: 'growth',
    label: '增长阶梯',
    hint: '增长、提升、成效、业绩',
    keywords: ['增长', '提升', '成效', '效率', '业绩', '收益', '增幅', '速度', '翻倍', '成长']
  },
  {
    id: 'orbit',
    label: '战略轨道',
    hint: '战略、聚焦、愿景、核心',
    keywords: ['战略', '聚焦', '愿景', '核心', '定位', '使命', '全局', '长期', '格局']
  },
  {
    id: 'layers',
    label: '分层架构',
    hint: '架构、体系、平台、底座',
    keywords: ['架构', '体系', '平台', '底座', '能力', '基础设施', '技术', '中台', '系统']
  },
  {
    id: 'wave',
    label: '趋势浪潮',
    hint: '趋势、变革、转型、周期',
    keywords: ['趋势', '变革', '转型', '浪潮', '周期', '演变', '迭代', '演进', '升级']
  },
  {
    id: 'grid',
    label: '数据矩阵',
    hint: '数据、分析、指标、矩阵',
    keywords: ['数据', '分析', '指标', '矩阵', '评估', '统计', '调研', '报表', '监测']
  },
  {
    id: 'compass',
    label: '方向罗盘',
    hint: '方向、路径、指南、决策',
    keywords: ['方向', '路径', '指南', '决策', '导航', '路线', '怎么走', '策略', '选择']
  },
  {
    id: 'flow',
    label: '流程模块',
    hint: '流程、实施、落地、步骤',
    keywords: ['流程', '实施', '落地', '步骤', '阶段', '推进', '行动', '方案', '计划']
  },
  {
    id: 'spark',
    label: '创新火花',
    hint: '创新、洞察、突破、机会',
    keywords: ['创新', '洞察', '灵感', '突破', '机会', '亮点', '价值', '赋能', '重塑', '关键']
  },
  {
    id: 'horizon',
    label: '未来地平线',
    hint: '未来、展望、机遇、新篇',
    keywords: ['未来', '展望', '机遇', '新篇', '远景', '启航', '下一个', '三年', '明天', '希冀']
  },
  {
    id: 'shield',
    label: '安全护盾',
    hint: '安全、合规、风控、保障',
    keywords: ['安全', '风控', '合规', '防护', '隐私', '保障', '信任', '稳定', '可靠']
  },
  {
    id: 'puzzle',
    label: '协同拼图',
    hint: '整合、模块、方案、闭环',
    keywords: ['拼图', '整合', '模块', '闭环', '融合', '配套', '组合', '协同']
  },
  {
    id: 'hourglass',
    label: '效率时间',
    hint: '效率、周期、节奏、里程碑',
    keywords: ['时间', '周期', '节奏', '里程碑', '交付', '提速', '工期', '节点']
  },
  {
    id: 'brain',
    label: '智能引擎',
    hint: 'AI、模型、算法、认知',
    keywords: ['模型', '算法', '算力', '引擎', '认知', '推理', '大模型', '芯片', 'ai']
  }
];

const MOTIF_IDS = MOTIFS.map((motif) => motif.id);

const VISUAL_STYLE_GROUPS = [
  {
    id: 'tech',
    label: '科技与未来',
    styles: [
      { id: 'studio3d', label: '3D 深邃空间', desc: '深色棚拍光影 + 立体投影' },
      { id: 'neon', label: '暗夜霓虹线框', desc: '黑曜石底 + 透视激光网格' },
      { id: 'blueprint', label: '3D 精密蓝图', desc: '工程制图网格 + 标尺圆环' },
      { id: 'metallic', label: '液态金属光泽', desc: '高反光金属渐变 + 暗调舞台' },
      { id: 'cybergrid', label: '赛博矩阵光束', desc: '暗紫电光 + 高密科技矩阵' }
    ]
  },
  {
    id: 'business',
    label: '商务与咨询',
    styles: [
      { id: 'editorial', label: '纸感立体海报', desc: '浅暖纸感底 + 瑞士网格' },
      { id: 'minimal3d', label: '极简留白立体', desc: '纯净浅灰留白 + 精致色块' },
      { id: 'corporate_glass', label: '商务磨砂透视', desc: '稳重深蓝底 + 透明玻璃层' },
      { id: 'monolith', label: '高端黑金石碑', desc: '深炭黑底 + 高对比亮金棱线' }
    ]
  },
  {
    id: 'creative',
    label: '创意与发布',
    styles: [
      { id: 'frosted', label: '极光磨砂玻璃', desc: '极光渐变底 + 通透磨砂框' },
      { id: 'one_skill', label: 'One Skill 暗黑玻璃', desc: '深曜石底 + 电光渐变 + 磨砂玻璃边框' },
      { id: 'duotone', label: '双色撞色波普', desc: '主辅色强撞 + 纯白高光' },
      { id: 'gradient_mesh', label: '弥散渐变流体', desc: '多点彩色弥散光斑' },
      { id: 'sunset_glow', label: '落日暖光剪影', desc: '暖调余晖渐变 + 柔光轮廓' }
    ]
  },
  {
    id: 'soft',
    label: '柔和与人文',
    styles: [
      { id: 'clay', label: '柔和 3D 黏土', desc: '柔光粉彩 + 奶油质感体块' },
      { id: 'pastel_paper', label: '莫兰迪拼贴纸艺', desc: '低饱和柔雅纸艺层次' },
      { id: 'nordic_mist', label: '北欧雾面极简', desc: '冷灰雾面质感 + 克制线条' },
      { id: 'warm_sand', label: '暖沙建筑光影', desc: '暖米沙色 + 柔和建筑投影' }
    ]
  }
];

const VISUAL_STYLES = [
  { id: 'auto', label: '智能混搭（按主题自动组合）' },
  ...VISUAL_STYLE_GROUPS.flatMap((group) => group.styles)
];

const CONCRETE_STYLES = VISUAL_STYLE_GROUPS.flatMap((group) => group.styles.map((s) => s.id));

function escXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function clipLabel(value, maxLen = 12) {
  const clean = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1)}…`;
}

function hashString(value) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function seededRandom(seedText) {
  let state = hashString(String(seedText || 'slide')) || 1;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pageText(page) {
  const content = Array.isArray(page && page.content) ? page.content : [];
  return [page && page.title, page && page.summary, ...content.map((item) => (typeof item === 'string' ? item : item && item.text))]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

function normalizeItemText(item) {
  const raw = typeof item === 'string' ? item : (item && item.text) || '';
  return String(raw || '').replace(/\s+/g, ' ').trim();
}

// Stable content signature of a page: title + key message + bullets. It is
// part of every illustration seed, so editing or AI-rewriting a page always

function topicText(topic) {
  return String(topic || '').trim().toLowerCase();
}

module.exports = {
  CANVAS_W,
  CANVAS_H,
  CANVAS_ASPECT,
  DEEPEST,
  WHITE,
  MOTIFS,
  MOTIF_IDS,
  VISUAL_STYLE_GROUPS,
  VISUAL_STYLES,
  CONCRETE_STYLES,
  escXml,
  clipLabel,
  hashString,
  seededRandom,
  pageText,
  normalizeItemText,
  topicText
};
