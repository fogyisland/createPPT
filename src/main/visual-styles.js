// Style selection and the colour palette of the illustration engine: which
// visual style a slide gets, and what colours that style is painted with.

const { mixColors, ensureContrast } = require('./themes').colorUtils;
const { hex } = require('./visual-shapes');
const {
  CONCRETE_STYLES, DEEPEST, WHITE, seededRandom, pageText
} = require('./visual-tokens');

function normalizeVisualStyle(value) {
  const raw = String(value || '').trim();
  const lower = raw.toLowerCase();
  if (lower === 'auto') return 'auto';
  if (lower.startsWith('combo:')) {
    const picked = lower.slice(6).split(',').map((s) => s.trim()).filter((s) => CONCRETE_STYLES.includes(s));
    const unique = Array.from(new Set(picked));
    if (unique.length === 1) return unique[0];
    if (unique.length > 1) return `combo:${unique.join(',')}`;
    return 'auto';
  }
  return CONCRETE_STYLES.includes(lower) ? lower : '';
}

const DIRECTION_STYLE_POOLS = {
  executive: ['studio3d', 'editorial', 'minimal3d', 'frosted'],
  review: ['editorial', 'minimal3d', 'studio3d', 'clay'],
  training: ['clay', 'frosted', 'editorial', 'minimal3d'],
  pitch: ['one_skill', 'studio3d', 'frosted', 'duotone', 'metallic'],
  launch: ['one_skill', 'duotone', 'frosted', 'clay', 'studio3d'],
  academic: ['blueprint', 'editorial', 'minimal3d', 'studio3d'],
  proposal: ['blueprint', 'studio3d', 'editorial', 'metallic'],
  marketing: ['duotone', 'clay', 'frosted', 'studio3d']
};

function pickStylePool(topic = '', page = null, direction = 'auto') {
  const text = `${topic} ${pageText(page)}`.toLowerCase();
  if (/(ai|智能|算法|算力|模型|芯片|代码|软件|系统|云|数据|网络|赛博|未来|科技)/.test(text)) {
    return ['studio3d', 'neon', 'blueprint', 'metallic'];
  }
  if (/(工程|制造|建筑|工业|能源|汽车|硬件|架构|基建|物流|城市)/.test(text)) {
    return ['blueprint', 'metallic', 'studio3d', 'editorial'];
  }
  if (/(教育|医疗|健康|环保|生态|农业|校园|公益|文化|生活)/.test(text)) {
    return ['clay', 'frosted', 'editorial', 'minimal3d'];
  }
  if (/(品牌|营销|增长|消费|零售|发布|创意|设计|活动|电商)/.test(text)) {
    return ['duotone', 'frosted', 'clay', 'studio3d'];
  }
  if (DIRECTION_STYLE_POOLS[direction]) return DIRECTION_STYLE_POOLS[direction];
  return CONCRETE_STYLES;
}

const DARK_STYLE_IDS = new Set([
  'studio3d', 'neon', 'blueprint', 'metallic', 'cybergrid',
  'corporate_glass', 'monolith', 'frosted', 'one_skill', 'gradient_mesh', 'sunset_glow'
]);

// The styles a dark theme falls back to when none of the pool's styles are
// dark enough. Shared by the per-slide picker and the deck-wide picker so the
// two can never disagree.
const DARK_FALLBACK_STYLES = ['one_skill', 'studio3d', 'frosted', 'corporate_glass'];

// Keeps only the styles that survive a dark theme, falling back to the
// built-in dark set when the pool has none.
function filterDarkStyles(pool) {
  const dark = (Array.isArray(pool) ? pool : []).filter((id) => DARK_STYLE_IDS.has(id));
  return dark.length > 0 ? dark : DARK_FALLBACK_STYLES;
}

function resolveVisualStyle(style, index = 0, seed = '', context = null, previousStyle = '') {
  const normalized = normalizeVisualStyle(style);
  if (normalized && normalized.startsWith('combo:')) {
    const comboPool = normalized.slice(6).split(',');
    return pickDistinctStyle(comboPool, index, seed, previousStyle);
  }
  if (normalized && normalized !== 'auto') return normalized;
  let pool = context
    ? pickStylePool(context.topic, context.page, context.direction)
    : CONCRETE_STYLES;
  if (context && context.theme && context.theme.isDark) {
    pool = filterDarkStyles(pool);
  }
  return pickDistinctStyle(pool, index, seed, previousStyle);
}

// Style picking used to be `(index + hash) % pool.length`. FNV-1a has a weak
// low-bit avalanche, so the modulo only saw a 4-state automaton walking the
// seed string: whole decks ended up sharing one single style ("格式没有变化").
// A seeded PRNG gives a well mixed draw, and the previous slide's style is
// excluded so two consecutive illustrations never look like the same template.
function pickDistinctStyle(pool, index, seed, previousStyle) {
  const list = (Array.isArray(pool) ? pool : []).filter(Boolean);
  if (list.length === 0) return 'studio3d';
  if (list.length === 1) return list[0];
  const rnd = seededRandom(`${seed || 'slide'}#style`);
  let pick = Math.floor(rnd() * list.length) % list.length;
  if (previousStyle && list[pick] === previousStyle) {
    const offset = 1 + (Math.floor(rnd() * (list.length - 1)) % (list.length - 1));
    pick = (pick + offset) % list.length;
  }
  return list[pick];
}

function buildPalette(theme, styleId = 'studio3d') {
  const deepBase = mixColors(theme.primary, DEEPEST, 0.42);
  const hot = ensureContrast(theme.accent, deepBase, 4.5, 'FFFFFF');
  const base = {
    deepA: mixColors(theme.secondary, DEEPEST, 0.45),
    deepB: deepBase,
    deepC: mixColors(theme.accent, DEEPEST, 0.54),
    primary: theme.primary,
    mid: theme.secondary,
    glow: theme.accent,
    hot,
    soft: mixColors(theme.accent, 'FFFFFF', 0.48),
    lit: mixColors(theme.primary, 'FFFFFF', 0.42),
    shade: mixColors(theme.secondary, DEEPEST, 0.68),
    hotLit: mixColors(hot, 'FFFFFF', 0.35),
    hotShade: mixColors(hot, DEEPEST, 0.55),
    frameInk: WHITE,
    isLightBg: false
  };
  let palette = base;
  if (styleId === 'frosted') {
    palette = {
      ...base,
      deepA: mixColors(theme.primary, '1E293B', 0.62),
      deepB: mixColors(theme.accent, '1E293B', 0.52),
      deepC: mixColors(theme.secondary, '0F172A', 0.58)
    };
  } else if (styleId === 'editorial') {
    const paper = mixColors(theme.bg || 'FFFFFF', 'FAF7F2', 0.45);
    palette = {
      ...base,
      deepA: paper,
      deepB: mixColors(paper, theme.primary, 0.92),
      deepC: mixColors(paper, theme.accent, 0.9),
      lit: mixColors(theme.primary, 'FFFFFF', 0.25),
      shade: mixColors(theme.secondary, '1E293B', 0.72),
      frameInk: theme.ink || '1A2230',
      isLightBg: true
    };
  } else if (styleId === 'clay') {
    palette = {
      ...base,
      deepA: mixColors(theme.primary, 'F4F6FA', 0.22),
      deepB: mixColors(theme.accent, 'FFF7F0', 0.26),
      deepC: mixColors(theme.secondary, 'EEF2F6', 0.24),
      lit: mixColors(theme.primary, 'FFFFFF', 0.52),
      shade: mixColors(theme.primary, '334155', 0.65),
      hotLit: mixColors(hot, 'FFFFFF', 0.45),
      hotShade: mixColors(hot, '475569', 0.62),
      frameInk: theme.ink || '1A2230',
      isLightBg: true
    };
  } else if (styleId === 'neon') {
    palette = {
      ...base,
      deepA: '070B14',
      deepB: '04060C',
      deepC: mixColors(theme.primary, '05070E', 0.22)
    };
  } else if (styleId === 'blueprint') {
    const bp = mixColors(theme.secondary, '0B2545', 0.52);
    palette = {
      ...base,
      deepA: bp,
      deepB: mixColors(theme.primary, '071930', 0.45),
      deepC: mixColors(theme.secondary, '051124', 0.6)
    };
  } else if (styleId === 'duotone') {
    palette = {
      ...base,
      deepA: theme.secondary,
      deepB: theme.primary,
      deepC: mixColors(theme.primary, DEEPEST, 0.35),
      lit: mixColors(theme.accent, 'FFFFFF', 0.62),
      hotLit: WHITE
    };
  } else if (styleId === 'metallic') {
    palette = {
      ...base,
      deepA: '111827',
      deepB: mixColors(theme.primary, '1F2937', 0.28),
      deepC: '090D16',
      lit: mixColors(theme.primary, 'FFFFFF', 0.65),
      soft: mixColors(theme.accent, 'FFFFFF', 0.72),
      shade: mixColors(theme.secondary, '030712', 0.78)
    };
  } else if (styleId === 'minimal3d') {
    palette = {
      ...base,
      deepA: 'F8FAFC',
      deepB: 'FFFFFF',
      deepC: mixColors(theme.primary, 'F1F5F9', 0.08),
      lit: mixColors(theme.primary, 'FFFFFF', 0.32),
      shade: mixColors(theme.secondary, '1E293B', 0.78),
      frameInk: theme.ink || '1E293B',
      isLightBg: true
    };
  } else if (styleId === 'cybergrid') {
    palette = {
      ...base,
      deepA: '090418',
      deepB: mixColors(theme.primary, '0A051E', 0.25),
      deepC: mixColors(theme.accent, '050210', 0.22),
      hot: ensureContrast(theme.accent, '090418', 5.0, 'FFFFFF')
    };
  } else if (styleId === 'corporate_glass') {
    palette = {
      ...base,
      deepA: mixColors(theme.secondary, '0F172A', 0.65),
      deepB: mixColors(theme.primary, '0F172A', 0.58),
      deepC: mixColors(theme.primary, '1E293B', 0.72)
    };
  } else if (styleId === 'monolith') {
    palette = {
      ...base,
      deepA: '121316',
      deepB: '1A1C20',
      deepC: mixColors(theme.primary, '0B0C0E', 0.16),
      lit: mixColors(theme.accent, 'FFFFFF', 0.45),
      shade: '090A0C'
    };
  } else if (styleId === 'gradient_mesh') {
    palette = {
      ...base,
      deepA: mixColors(theme.primary, '312E81', 0.55),
      deepB: mixColors(theme.accent, '1E1B4B', 0.48),
      deepC: mixColors(theme.secondary, '0F172A', 0.6)
    };
  } else if (styleId === 'sunset_glow') {
    palette = {
      ...base,
      deepA: mixColors(theme.primary, '431407', 0.45),
      deepB: mixColors(theme.accent, '7C2D12', 0.42),
      deepC: mixColors(theme.secondary, '1C1917', 0.55)
    };
  } else if (styleId === 'pastel_paper') {
    const bg = mixColors(theme.primary, 'F5F3EE', 0.12);
    palette = {
      ...base,
      deepA: bg,
      deepB: mixColors(theme.accent, 'FAF8F5', 0.15),
      deepC: mixColors(theme.secondary, 'EDE9E0', 0.14),
      lit: mixColors(theme.primary, 'FFFFFF', 0.45),
      shade: mixColors(theme.secondary, '475569', 0.52),
      frameInk: theme.ink || '334155',
      isLightBg: true
    };
  } else if (styleId === 'nordic_mist') {
    palette = {
      ...base,
      deepA: 'EEF2F6',
      deepB: 'F8FAFC',
      deepC: mixColors(theme.primary, 'E2E8F0', 0.12),
      lit: mixColors(theme.primary, 'FFFFFF', 0.38),
      shade: mixColors(theme.secondary, '334155', 0.68),
      frameInk: '334155',
      isLightBg: true
    };
  } else if (styleId === 'warm_sand') {
    palette = {
      ...base,
      deepA: 'F7F1E8',
      deepB: 'FBF8F3',
      deepC: mixColors(theme.primary, 'EFE5D8', 0.14),
      lit: mixColors(theme.primary, 'FFFFFF', 0.35),
      shade: mixColors(theme.secondary, '44403C', 0.65),
      frameInk: '44403C',
      isLightBg: true
    };
  } else if (styleId === 'one_skill') {
    palette = {
      ...base,
      deepA: '0F1117',
      deepB: '0B0F19',
      deepC: mixColors(theme.accent, '7928CA', 0.45),
      glow: mixColors(theme.accent, '00DFD8', 0.5),
      hot: ensureContrast(mixColors(theme.accent, '00DFD8', 0.45), '0F1117', 4.8, 'FFFFFF'),
      lit: mixColors(theme.primary, 'FFFFFF', 0.48),
      soft: mixColors('00DFD8', 'FFFFFF', 0.4),
      frameInk: 'F8FAFC'
    };
  }
  if (theme && theme.isDark && palette.isLightBg) {
    return {
      ...palette,
      deepA: theme.bg || '0F1117',
      deepB: theme.surface || '161B26',
      deepC: mixColors(theme.primary, '070B16', 0.32),
      frameInk: 'F8FAFC',
      isLightBg: false
    };
  }
  return palette;
}

function styleCssLayer(p, styleId) {
  if (styleId === 'blueprint') {
    return `<style>.scene-art polygon,.scene-art rect,.scene-art circle,.scene-art ellipse{fill-opacity:0.24 !important;stroke:${WHITE} !important;stroke-opacity:0.82 !important;stroke-width:2px !important;}</style>`;
  }
  if (styleId === 'neon' || styleId === 'cybergrid') {
    return `<style>.scene-art polygon,.scene-art rect{fill-opacity:0.22 !important;stroke:${hex(p.hot)} !important;stroke-opacity:0.92 !important;stroke-width:2.4px !important;}</style>`;
  }
  if (styleId === 'duotone') {
    return `<style>.scene-art polygon,.scene-art rect{stroke:${hex(p.deepA)} !important;stroke-opacity:0.55 !important;stroke-width:2.5px !important;}</style>`;
  }
  if (styleId === 'clay') {
    return `<style>.scene-art polyline,.scene-art line{stroke-opacity:0.15 !important;}</style>`;
  }
  if (styleId === 'one_skill') {
    return `<style>.scene-art polygon,.scene-art rect{stroke:${WHITE} !important;stroke-opacity:0.42 !important;stroke-width:1.8px !important;}</style>`;
  }
  return '';
}

module.exports = {
  normalizeVisualStyle,
  pickStylePool,
  resolveVisualStyle,
  filterDarkStyles,
  buildPalette,
  styleCssLayer
};
