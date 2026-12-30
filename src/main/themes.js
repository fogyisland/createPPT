// Theme tokens for the PPT renderer.
// Raw palettes keep the original 19 named themes; the exported THEMES map enriches
// each one with a full editorial token set (surfaces, hairline, contrast-safe
// on-colors and text-safe highlight colors) derived at module load.

function parseHex(hex) {
  const clean = String(hex || '').replace('#', '').trim();
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, '0').slice(0, 6);
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16)
  ];
}

function toHex(rgb) {
  return rgb
    .map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

// weight is the share of colorA (0 = colorB, 1 = colorA).
function mixColors(colorA, colorB, weight) {
  const a = parseHex(colorA);
  const b = parseHex(colorB);
  const w = Math.max(0, Math.min(1, weight));
  return toHex([
    a[0] * w + b[0] * (1 - w),
    a[1] * w + b[1] * (1 - w),
    a[2] * w + b[2] * (1 - w)
  ]);
}

function channelLuminance(value) {
  const s = value / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function luminance(hex) {
  const [r, g, b] = parseHex(hex);
  return 0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b);
}

function contrastRatio(colorA, colorB) {
  const la = luminance(colorA);
  const lb = luminance(colorB);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

const LIGHT_ON = 'FFFFFF';
const DARK_ON = '1A2230';

// Pick the text color for a filled color block. White wins when it clears a
// usable large-text contrast (>= 3.5:1); otherwise dark ink is used.
function pickOnColor(fill) {
  return contrastRatio(fill, LIGHT_ON) >= 3.5 ? LIGHT_ON : DARK_ON;
}

// Nudge a foreground color toward ink until it clears the requested contrast
// against the background (used for muted text and accent-on-light fills).
function ensureContrast(foreground, background, minRatio, ink) {
  let current = foreground;
  for (let i = 0; i < 8 && contrastRatio(current, background) < minRatio; i++) {
    current = mixColors(current, ink, 0.82);
  }
  return current;
}

const RAW_THEMES = {
  corporate: {
    name: '企业蓝',
    primary: '0288D1', secondary: '01579B',
    bg: 'FFFFFF', text: '212121', subtext: '757575',
    accent: '00BCD4'
  },
  midnight: {
    name: '午夜蓝',
    primary: '1A237E', secondary: '000051',
    bg: 'FFFFFF', text: '212121', subtext: '757575',
    accent: '5C6BC0'
  },
  emerald: {
    name: '翡翠绿',
    primary: '00695C', secondary: '004D40',
    bg: 'FFFFFF', text: '212121', subtext: '757575',
    accent: '26A69A'
  },
  forest: {
    name: '森林绿',
    primary: '2E7D32', secondary: '1B5E20',
    bg: 'FFFFFF', text: '212121', subtext: '757575',
    accent: '66BB6A'
  },
  minimal: {
    name: '极简白',
    primary: '212121', secondary: '424242',
    bg: 'FFFFFF', text: '212121', subtext: '757575',
    accent: '000000'
  },
  nordic: {
    name: '北欧灰',
    primary: '546E7A', secondary: '37474F',
    bg: 'FAFAFA', text: '263238', subtext: '78909C',
    accent: '90A4AE'
  },
  peach: {
    name: '蜜桃粉',
    primary: 'E91E63', secondary: 'C2185B',
    bg: 'FFF8F5', text: '4E342E', subtext: '8D6E63',
    accent: 'F48FB1'
  },
  lavender: {
    name: '薰衣草',
    primary: '7E57C2', secondary: '5E35B1',
    bg: 'FAF8FF', text: '311B92', subtext: '7C4DFF',
    accent: 'B388FF'
  },
  gradient: {
    name: '渐变炫彩',
    primary: '667EEA', secondary: '764BA2',
    bg: 'FFFFFF', text: '2D3748', subtext: '718096',
    accent: 'F093FB'
  },
  sunset: {
    name: '日落橙',
    primary: 'FF6D00', secondary: 'E65100',
    bg: 'FFF8F0', text: '3E2723', subtext: '6D4C41',
    accent: 'FFAB40'
  },
  ocean: {
    name: '海洋蓝',
    primary: '0277BD', secondary: '01579B',
    bg: 'F0F7FF', text: '0D47A1', subtext: '1976D2',
    accent: '4FC3F7'
  },
  coral: {
    name: '珊瑚红',
    primary: 'F44336', secondary: 'C62828',
    bg: 'FFF5F5', text: 'B71C1C', subtext: 'D32F2F',
    accent: 'EF9A9A'
  },
  gold: {
    name: '香槟金',
    primary: 'C9A227', secondary: '8B6914',
    bg: 'FFFEF5', text: '3E2723', subtext: '6D4C41',
    accent: 'FFD54F'
  },
  burgundy: {
    name: '勃艮第红',
    primary: '880E4F', secondary: '560027',
    bg: 'FFF5F8', text: '4A0025', subtext: 'AD1457',
    accent: 'F06292'
  },
  slate: {
    name: '石墨灰',
    primary: '455A64', secondary: '263238',
    bg: 'F5F7F8', text: '263238', subtext: '607D8B',
    accent: '90A4AE'
  },
  teal: {
    name: '青碧色',
    primary: '00897B', secondary: '004D40',
    bg: 'F0FFF9', text: '004D40', subtext: '26A69A',
    accent: '64FFDA'
  },
  mango: {
    name: '芒果黄',
    primary: 'F9A825', secondary: 'F57F17',
    bg: 'FFFFF0', text: '3E2723', subtext: '795548',
    accent: 'FFEE58'
  },
  violet: {
    name: '紫罗兰',
    primary: '8E24AA', secondary: '6A1B9A',
    bg: 'FAF5FF', text: '4A148C', subtext: '7B1FA2',
    accent: 'CE93D8'
  },
  mint: {
    name: '薄荷绿',
    primary: '43A047', secondary: '2E7D32',
    bg: 'F1FFF5', text: '1B5E20', subtext: '388E3C',
    accent: '81C784'
  }
};

function buildTheme(id, raw) {
  const ink = raw.text;
  const surface = mixColors('FFFFFF', raw.primary, 0.955);
  const surfaceAlt = mixColors(raw.bg, raw.primary, 0.93);
  const line = mixColors(raw.bg, raw.primary, 0.82);
  const muted = ensureContrast(raw.subtext, raw.bg, 4.5, ink);
  const primaryText = ensureContrast(raw.primary, raw.bg, 3.2, ink);
  const secondaryText = ensureContrast(raw.secondary, raw.bg, 3.2, ink);
  const onPrimary = pickOnColor(raw.primary);
  const onSecondary = pickOnColor(raw.secondary);
  const onAccent = pickOnColor(raw.accent);
  // Decorative accent tones that stay visible on dark/bright panels and on
  // near-white surfaces (e.g. a pale yellow accent on a gold theme).
  const accentOnPrimary = ensureContrast(raw.accent, raw.primary, 2.2, onPrimary);
  const accentOnLight = ensureContrast(raw.accent, surface, 2.5, primaryText);
  return {
    id,
    name: raw.name,
    primary: raw.primary,
    secondary: raw.secondary,
    accent: raw.accent,
    accentOnLight,
    accentOnPrimary,
    bg: raw.bg,
    surface,
    surfaceAlt,
    line,
    ink,
    muted,
    primaryText,
    secondaryText,
    onPrimary,
    onSecondary,
    onAccent,
    font: raw.font || '',
    numFont: raw.numFont || raw.font || '',
    // legacy aliases kept for theme previews and older callers
    text: ink,
    subtext: muted,
    headerBg: raw.primary
  };
}

const THEMES = Object.entries(RAW_THEMES).reduce((acc, [id, raw]) => {
  acc[id] = buildTheme(id, raw);
  return acc;
}, {});

function listThemes() {
  return Object.values(THEMES).map((theme) => ({
    id: theme.id,
    name: theme.name,
    primary: theme.primary,
    secondary: theme.secondary,
    accent: theme.accent,
    bg: theme.bg,
    headerBg: theme.headerBg
  }));
}

function isValidHexColor(value) {
  return /^#?[0-9a-fA-F]{6}$/.test(String(value || '').trim());
}

function normalizeHexColor(value) {
  return String(value || '').trim().replace(/^#/, '').toUpperCase();
}

function sanitizeFontName(value) {
  const name = String(value || '').trim().slice(0, 60);
  if (!name) return '';
  // Font names may contain letters, digits, CJK, spaces and a few separators;
  // anything else (quotes, semicolons, control chars) is rejected outright.
  return /^[A-Za-z0-9\u4e00-\u9fff ._-]+$/.test(name) ? name : '';
}

// Dark backgrounds would flip every layout's ink/surface assumptions, and a
// light imported text color would destroy contrast, so palette overrides are
// normalised back into the light editorial system before tokens are built.
function sanitizePaletteOptions(options) {
  const src = options && typeof options === 'object' ? options : {};
  return {
    secondary: isValidHexColor(src.secondary) ? normalizeHexColor(src.secondary) : '',
    bg: isValidHexColor(src.bg) ? normalizeHexColor(src.bg) : '',
    text: isValidHexColor(src.text) ? normalizeHexColor(src.text) : '',
    accent: isValidHexColor(src.accent) ? normalizeHexColor(src.accent) : '',
    font: sanitizeFontName(src.font),
    numFont: sanitizeFontName(src.numFont) || sanitizeFontName(src.font)
  };
}

// Build a complete, contrast-safe token set from a single brand color (plus
// optional palette/font overrides extracted from a .pptx). All derived colors
// pass through the same buildTheme() guardrails as the built-in palettes, so
// custom themes keep the muted / on-color contrast tests green.
function createCustomTheme(primaryHex, name = '品牌定制', options = {}) {
  if (!isValidHexColor(primaryHex)) {
    throw new Error('品牌色格式不正确，请填写 6 位十六进制颜色（如 #0288D1）');
  }
  const primary = normalizeHexColor(primaryHex);
  const extra = sanitizePaletteOptions(options);
  const lightBg = extra.bg && luminance(extra.bg) >= 0.78 ? extra.bg : '';
  const bg = lightBg || mixColors('FFFFFF', primary, 0.975);
  const rawText = extra.text || '1A2230';
  const text = contrastRatio(rawText, bg) >= 7 ? rawText : '1A2230';
  return buildTheme('custom', {
    name,
    primary,
    secondary: extra.secondary || mixColors(primary, '0B1220', 0.68),
    bg,
    text,
    subtext: mixColors(primary, '6B7280', 0.35),
    accent: extra.accent || mixColors(primary, 'FFFFFF', 0.5),
    font: extra.font,
    numFont: extra.numFont
  });
}

function summarizeTheme(theme) {
  return {
    id: theme.id,
    name: theme.name,
    primary: theme.primary,
    secondary: theme.secondary,
    headerBg: theme.headerBg,
    font: theme.font || '',
    isCustom: Boolean(theme.id === 'custom')
  };
}

function applyThemeMode(theme, mode = 'light') {
  if (!theme || mode !== 'dark') return theme;
  const bg = mixColors('0F1117', theme.secondary || theme.primary, 0.92);
  const surface = mixColors('161B26', theme.secondary || theme.primary, 0.9);
  const surfaceAlt = mixColors('1E2434', theme.primary, 0.88);
  const line = mixColors(surfaceAlt, LIGHT_ON, 0.84);
  const ink = 'F8FAFC';
  const muted = ensureContrast('94A3B8', bg, 4.5, LIGHT_ON);
  const primaryText = ensureContrast(theme.accent || theme.primary, bg, 3.2, LIGHT_ON);
  const secondaryText = ensureContrast(theme.primary, bg, 3.2, LIGHT_ON);
  const accentOnLight = ensureContrast(theme.accent || theme.primary, surface, 2.5, LIGHT_ON);
  return {
    ...theme,
    bg,
    surface,
    surfaceAlt,
    line,
    ink,
    muted,
    primaryText,
    secondaryText,
    accentOnLight,
    text: ink,
    subtext: muted,
    isDark: true
  };
}

function resolveTheme(themeId, customPrimary, customOptions, mode = 'light') {
  let base;
  if (themeId === 'custom') {
    const primary = customPrimary || (customOptions && customOptions.primary);
    base = isValidHexColor(primary) ? createCustomTheme(primary, '品牌定制', customOptions) : THEMES.corporate;
  } else {
    // THEMES is a plain object literal: a model- or renderer-supplied id of
    // "constructor" would resolve to Object.prototype.constructor and produce a
    // colourless theme. Only own properties may name a theme.
    base = Object.hasOwn(THEMES, themeId) ? THEMES[themeId] : THEMES.corporate;
  }
  return applyThemeMode(base, mode);
}

module.exports = {
  THEMES,
  listThemes,
  isValidHexColor,
  normalizeHexColor,
  createCustomTheme,
  sanitizePaletteOptions,
  summarizeTheme,
  resolveTheme,
  colorUtils: { parseHex, mixColors, luminance, contrastRatio, pickOnColor, ensureContrast }
};
