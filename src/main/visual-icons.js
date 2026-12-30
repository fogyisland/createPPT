// Curated 24x24 vector icon paths (Lucide-inspired) and semantic matcher for
// injecting concrete, recognizable symbols into generated slide illustrations.
const { r2 } = require('./visual-shapes');

const WHITE = '#FFFFFF';

const ICONS = {
  rocket: {
    keywords: ['增长', '发射', '启动', '加速', '突破', '腾飞', '扩张', '上线', '发布'],
    paths: '<path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/>'
  },
  shield: {
    keywords: ['安全', '风控', '合规', '防护', '隐私', '保障', '信任', '稳定', '可靠'],
    paths: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>'
  },
  cpu: {
    keywords: ['ai', '智能', '模型', '算法', '算力', '芯片', '引擎', '推理', '技术', '代码'],
    paths: '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3"/>'
  },
  database: {
    keywords: ['数据', '存储', '底座', '仓库', '中台', '指标', '统计', '资产'],
    paths: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/><path d="M3 12c0 1.66 4 3 9 3s9-1.34 9-3"/>'
  },
  trendingUp: {
    keywords: ['趋势', '收益', '营收', '利润', '转化', '业绩', '翻倍', '提升'],
    paths: '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>'
  },
  target: {
    keywords: ['目标', '战略', '聚焦', '核心', '定位', '精准', '使命', 'kpi'],
    paths: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>'
  },
  globe: {
    keywords: ['全球', '生态', '互联', '出海', '市场', '宏观', '行业', '网络'],
    paths: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>'
  },
  layers: {
    keywords: ['架构', '体系', '分层', '平台', '结构', '模块', '能力'],
    paths: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>'
  },
  zap: {
    keywords: ['效率', '提速', '敏捷', '自动化', '赋能', '创新', '能量', '快'],
    paths: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>'
  },
  clock: {
    keywords: ['时间', '周期', '节奏', '里程碑', '交付', '工期', '阶段', '规划'],
    paths: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>'
  },
  users: {
    keywords: ['团队', '组织', '用户', '客户', '协作', '合作', '人才', '伙伴'],
    paths: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'
  },
  compass: {
    keywords: ['方向', '路径', '指南', '决策', '导航', '策略', '路线', '选择'],
    paths: '<circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>'
  },
  lightbulb: {
    keywords: ['洞察', '灵感', '创意', '亮点', '价值', '方案', '思考', '机会'],
    paths: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>'
  },
  award: {
    keywords: ['荣誉', '标杆', '领先', '第一', '优势', '成果', '品牌', '品质'],
    paths: '<circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/>'
  },
  barChart: {
    keywords: ['分析', '评估', '对比', '报表', '调研', '监测', '复盘', '总结'],
    paths: '<line x1="12" y1="20" x2="12" y2="10"/><line x1="18" y1="20" x2="18" y2="4"/><line x1="6" y1="20" x2="6" y2="16"/>'
  }
};

const MOTIF_ICON_FALLBACK = {
  network: 'globe',
  growth: 'trendingUp',
  orbit: 'target',
  layers: 'layers',
  wave: 'zap',
  grid: 'database',
  compass: 'compass',
  flow: 'clock',
  spark: 'lightbulb',
  horizon: 'rocket',
  shield: 'shield',
  puzzle: 'users',
  hourglass: 'clock',
  brain: 'cpu'
};

// ASCII keywords ("ai", "kpi") must match whole words only, otherwise "ai"
// would also fire inside "email" / "detail" / "available" and every AI-ish deck
// would collapse onto the same CPU glyph. CJK keywords stay substring matches.
function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function countKeyword(text, keyword) {
  const kw = String(keyword || '').trim().toLowerCase();
  if (!kw) return 0;
  // eslint-disable-next-line no-control-regex
  if (/^[\x00-\x7F]+$/.test(kw)) {
    const pattern = new RegExp(`(?<![a-z0-9])${escapeRegExp(kw)}(?![a-z0-9])`, 'g');
    return (text.match(pattern) || []).length;
  }
  return text.split(kw).length - 1;
}

function selectIconId(page, motifId = 'spark', topic = '') {
  const content = Array.isArray(page && page.content) ? page.content : [];
  const text = [
    topic,
    page && page.title,
    page && page.summary,
    ...content.map((item) => (typeof item === 'string' ? item : item && item.text))
  ].filter(Boolean).join(' ').toLowerCase();

  let bestId = '';
  let bestScore = 0;
  for (const [id, def] of Object.entries(ICONS)) {
    const score = def.keywords.reduce((acc, kw) => acc + countKeyword(text, kw), 0);
    if (score > bestScore) {
      bestScore = score;
      bestId = id;
    }
  }
  return bestId || MOTIF_ICON_FALLBACK[motifId] || 'lightbulb';
}

// `shape: 'squircle'` switches the round badge into a rounded tile so a deck
// does not repeat the same circle on every single slide.
function renderIconBadge(cx, cy, radius, iconId, p, options = {}) {
  const icon = ICONS[iconId] || ICONS.lightbulb;
  const scale = Math.round(((radius * 1.05) / 24) * 100) / 100;
  const tx = Math.round((cx - 12 * scale) * 100) / 100;
  const ty = Math.round((cy - 12 * scale) * 100) / 100;
  const stroke = p && p.isLightBg ? `#${String(p.frameInk || '1A2230').replace(/^#/, '')}` : WHITE;
  const fill = p && p.isLightBg ? WHITE : `#${String(p.deepA || '0B1220').replace(/^#/, '')}`;
  const ring = p ? `#${String(p.hot || p.primary).replace(/^#/, '')}` : WHITE;
  const frame = options.shape === 'squircle'
    ? `<rect x="${r2(cx - radius)}" y="${r2(cy - radius)}" width="${r2(radius * 2)}" height="${r2(radius * 2)}" rx="${r2(radius * 0.42)}" fill="${fill}" fill-opacity="0.78" stroke="${ring}" stroke-opacity="0.88" stroke-width="2.5"/>`
    : `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="${fill}" fill-opacity="0.78" stroke="${ring}" stroke-opacity="0.88" stroke-width="2.5"/>`;
  return `<g filter="url(#shadow)">
    ${frame}
    <g transform="translate(${tx} ${ty}) scale(${scale})" fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      ${icon.paths}
    </g>
  </g>`;
}

module.exports = { ICONS, selectIconId, renderIconBadge, countKeyword };
