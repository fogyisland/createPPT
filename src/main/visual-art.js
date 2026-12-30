// Local editorial 3D illustration engine. Every slide visual is generated as
// a self-contained SVG/HTML scene from theme tokens — no remote image API, no
// bundled bitmap assets — using true 3D isometric/perspective projection,
// painter's-algorithm depth sorting, 3-point lighting (lit/mid/shadow facets),
// specular bevels, and volumetric glow, then rasterised by offscreen Chromium.
//
// This module is the entry point: it picks the motif and the style for a page,
// asks the painters for their layers and assembles the final SVG.

const { selectIconId, renderIconBadge } = require('./visual-icons');
const { r2, hex, pickVariant, specialAccents } = require('./visual-shapes');
const {
  CANVAS_W,
  CANVAS_H,
  CANVAS_ASPECT,
  WHITE,
  MOTIFS,
  MOTIF_IDS,
  VISUAL_STYLE_GROUPS,
  VISUAL_STYLES,
  CONCRETE_STYLES,
  clipLabel,
  hashString,
  seededRandom,
  pageText,
  normalizeItemText,
  topicText
} = require('./visual-tokens');
const {
  normalizeVisualStyle,
  pickStylePool,
  resolveVisualStyle,
  filterDarkStyles,
  buildPalette,
  styleCssLayer
} = require('./visual-styles');
const {
  svgDefs,
  backgroundLayer,
  frameLayer,
  accentDots,
  DRAWER_VARIANTS
} = require('./visual-drawers');

function extractTagFromItem(item) {
  const raw = typeof item === 'string' ? item : (item && item.text) || '';
  const text = String(raw || '').trim();
  if (!text) return '';
  const split = text.split(/[：:|｜]/);
  const candidate = (split[0] || text).trim();
  return clipLabel(candidate, 12);
}

function extractSceneTokens({ topic = '', page = null } = {}) {
  const title = String((page && page.title) || '').trim();
  const content = Array.isArray(page && page.content) ? page.content : [];
  const tags = content.map(extractTagFromItem).filter(Boolean).slice(0, 4);
  const kicker = clipLabel(topic || (page && page.summary) || '', 14);
  const headline = clipLabel(title, 16);
  return { kicker, headline, tags };
}

function normalizeMotif(value) {
  const key = String(value || '').trim().toLowerCase();
  return MOTIF_IDS.includes(key) ? key : '';
}


function pickDifferentMotif(index, previousMotif) {
  const candidate = MOTIFS[index % MOTIFS.length].id;
  return candidate === previousMotif ? MOTIFS[(index + 1) % MOTIFS.length].id : candidate;
}


function pageFingerprint(page) {
  const title = String((page && page.title) || '').replace(/\s+/g, ' ').trim();
  const summary = String((page && page.summary) || '').replace(/\s+/g, ' ').trim();
  const content = (Array.isArray(page && page.content) ? page.content : [])
    .map(normalizeItemText)
    .filter(Boolean)
    .join('｜');
  return `${title}#${summary}#${content}`;
}

// Pages that carry no copy of their own (cover, TOC, chapter dividers) must
// still look at the deck topic, otherwise their illustration is an arbitrary
// hash pick that never changes with the subject.

function selectMotif(page, index = 0, previousMotif = '', topic = '') {
  const explicit = normalizeMotif(page && (page.visual || page.motif));
  if (explicit && explicit !== previousMotif) return explicit;
  const text = pageText(page);
  const topicWords = topicText(topic);
  const scored = MOTIFS.map((motif) => ({
    id: motif.id,
    score: motif.keywords.reduce((total, word) => total + text.split(word).length - 1, 0)
  })).sort((a, b) => b.score - a.score);
  // Fall back to the deck topic so content-poor pages (cover / TOC) still get
  // a motif that follows the subject instead of an arbitrary constant.
  const topicScored = MOTIFS.map((motif) => ({
    id: motif.id,
    score: motif.keywords.reduce((total, word) => total + topicWords.split(word).length - 1, 0)
  })).sort((a, b) => b.score - a.score);
  const pool = scored[0].score > 0 ? scored : (topicScored[0].score > 0 ? topicScored : []);
  if (pool.length) {
    const fresh = pool.find((item) => item.score > 0 && item.id !== previousMotif)
      || pool.find((item) => item.id !== previousMotif);
    if (fresh) return fresh.id;
  }
  // Nothing matched: derive from the topic + copy fingerprint so two pages
  // with different copy do not collapse onto the same illustration.
  const seed = hashString(`${topicWords}|${pageFingerprint(page)}|${index}`);
  return pickDifferentMotif(seed, previousMotif);
}

function describeMotifGuides() {
  return MOTIFS.map((motif) => `- ${motif.id}（${motif.label}）：${motif.hint}`).join('\n');
}

function motifLabel(id) {
  const found = MOTIFS.find((motif) => motif.id === id);
  return found ? found.label : '';
}


const COMPOSITION_LAYOUTS = ['center', 'left', 'right', 'bottom'];

// A composition plan decides where the hero object sits and how much room the
// page structure gets. Two decks with the same topic but different copy get
// different plans, and consecutive pages never share the same layout — the
// same rule popular SVG deck generators use ("consecutive slides never repeat
// the same layout").
function selectComposition({ index = 0, topic = '', seed = '', role = 'content' }) {
  const offset = hashString(`${topicText(topic)}#${seed || 'deck'}`) % COMPOSITION_LAYOUTS.length;
  const layout = COMPOSITION_LAYOUTS[(Math.abs(Number(index) || 0) + offset) % COMPOSITION_LAYOUTS.length];
  const plan = {
    layout,
    scale: 1,
    dx: 0,
    dy: 0,
    badge: { x: 118, y: 134, r: 42, shape: 'circle' }
  };
  if (layout === 'left') {
    plan.scale = 0.76;
    plan.dx = 170;
    plan.badge = { x: 880, y: 132, r: 38, shape: 'squircle' };
  } else if (layout === 'right') {
    plan.scale = 0.76;
    plan.dx = -170;
    plan.badge = { x: 118, y: 132, r: 38, shape: 'squircle' };
  } else if (layout === 'bottom') {
    plan.scale = 0.72;
    plan.dy = -80;
    plan.badge = { x: 880, y: 132, r: 38, shape: 'squircle' };
  }
  if (role === 'cover' || role === 'toc') {
    // Cover and table-of-contents pages read as posters: the subject sits low
    // and smaller so the top of the frame stays calm, exactly like the
    // "atmospheric cover" primitive used by professional deck generators.
    plan.scale = Math.min(plan.scale, 0.72) * 0.88;
    plan.dy = 150;
    plan.dx = 0;
    plan.badge = { x: 118, y: 132, r: 36, shape: 'squircle' };
  }
  return plan;
}

// Deck-level rendering family. Microsoft Copilot's template guidance and
// every serious deck generator agree that a deck must read as one system:
// the rendering is locked per deck, and the page-to-page variety comes from
// composition, motif and structure instead of from mixing four visual
// languages on one slide set. Returns a primary + accent pair so adjacent
// pages still read differently while the deck stays coherent.
function resolveDeckStyles({ style = 'auto', topic = '', direction = 'auto', theme = null, seed = 'deck' } = {}) {
  const normalized = normalizeVisualStyle(style);
  if (normalized && normalized !== 'auto') {
    // An explicit style (or a user picked combo) always wins.
    return { primary: normalized, secondary: normalized, locked: true };
  }
  let pool = pickStylePool(topic, null, direction);
  if (theme && theme.isDark) {
    pool = filterDarkStyles(pool);
  }
  if (!pool.length) pool = CONCRETE_STYLES;
  const rnd = seededRandom(`${topic}|${direction}|${seed}#deckstyle`);
  const primary = pool[Math.floor(rnd() * pool.length) % pool.length];
  let secondary = pool[(pool.indexOf(primary) + 1 + Math.floor(rnd() * Math.max(1, pool.length - 1))) % pool.length];
  if (secondary === primary) secondary = pool[(pool.indexOf(primary) + 1) % pool.length];
  return { primary, secondary, locked: false };
}

// The illustration must not repeat the slide's copy: a generated image that
// carries the same bullet text as the slide reads as a screenshot of the
// slide. Instead the page structure becomes the picture: numeric series are
// drawn as bars, step lists as an ascending path, everything else as a calm
// arc. The numbers come from the outline, the labels never do.

const SERIES_ITEM_RE = /^([^|｜:：]{1,16})[|｜:：]\s*([-+]?\d+(?:\.\d+)?)\s*(%|％|万|亿|倍|x|X|人|次|元|个|分|项|台|单)?$/;

function extractStructure(page) {
  const content = Array.isArray(page && page.content) ? page.content : [];
  const items = content.map(normalizeItemText).filter(Boolean);
  const series = [];
  items.forEach((item) => {
    const match = item.match(SERIES_ITEM_RE);
    if (match) series.push({ label: match[1].trim(), value: Number(match[2]), unit: match[3] || '' });
  });
  if (series.length >= 2) return { kind: 'bars', series, count: series.length };
  if (items.length >= 3) return { kind: 'steps', count: items.length };
  return { kind: 'arc', count: Math.max(1, items.length) };
}

function drawStructureLayer(p, rnd, structure, plan) {
  if (!structure || !plan) return '';
  const vertical = plan.layout === 'left' || plan.layout === 'right';
  if (structure.kind === 'bars' && structure.series.length >= 2) {
    return vertical
      ? drawBarsVertical(p, rnd, structure.series, plan)
      : drawBarsHorizontal(p, rnd, structure.series);
  }
  if (structure.kind === 'steps') return drawSteps(p, rnd, structure.count);
  return drawArc(p, rnd, structure.count);
}

// Ascending bars whose heights encode the page's numbers — the picture states
// the data, the slide states the labels.
function drawBarsHorizontal(p, rnd, series) {
  const max = Math.max(...series.map((item) => Math.abs(item.value)), 1);
  const count = Math.min(series.length, 4);
  const items = series.slice(0, count);
  const barWidth = 54;
  const gap = 26;
  const total = count * barWidth + (count - 1) * gap;
  const startX = Math.max(80, 500 - total / 2);
  const baseY = 1010;
  const maxHeight = 210;
  const bars = items.map((item, index) => {
    const height = Math.max(26, Math.round((Math.abs(item.value) / max) * maxHeight));
    const x = startX + index * (barWidth + gap);
    const hot = index === count - 1;
    return `<g filter="url(#shadow)">
      <rect x="${r2(x)}" y="${r2(baseY - height)}" width="${barWidth}" height="${r2(height)}" rx="${r2(barWidth * 0.28)}" fill="${hot ? hex(p.hot) : hex(p.primary)}" opacity="${hot ? 0.95 : 0.72}"/>
      <rect x="${r2(x)}" y="${r2(baseY - height)}" width="${barWidth}" height="${r2(Math.min(18, height))}" rx="${r2(barWidth * 0.28)}" fill="${hot ? hex(p.hotLit) : hex(p.soft)}" opacity="0.9"/>
      <circle cx="${r2(x + barWidth / 2)}" cy="${r2(baseY - height - 10)}" r="5" fill="${hex(p.hotLit)}"/>
    </g>`;
  });
  return `<g opacity="0.92">
    <line x1="${r2(startX - 16)}" y1="${baseY + 4}" x2="${r2(startX + total + 6)}" y2="${baseY + 4}" stroke="${WHITE}" stroke-opacity="0.32" stroke-width="2"/>
    ${bars.join('')}
  </g>`;
}

function drawBarsVertical(p, rnd, series, plan) {
  const max = Math.max(...series.map((item) => Math.abs(item.value)), 1);
  const count = Math.min(series.length, 4);
  const items = series.slice(0, count);
  const x = plan.layout === 'left' ? 96 : 636;
  const rowHeight = 74;
  const maxWidth = 250;
  const rows = items.map((item, index) => {
    const width = Math.max(30, Math.round((Math.abs(item.value) / max) * maxWidth));
    const y = 380 + index * rowHeight;
    const hot = index === count - 1;
    return `<g filter="url(#shadow)">
      <rect x="${x}" y="${y}" width="${r2(width)}" height="26" rx="13" fill="${hot ? hex(p.hot) : hex(p.primary)}" opacity="${hot ? 0.95 : 0.7}"/>
      <rect x="${x}" y="${y}" width="${r2(Math.min(70, width))}" height="26" rx="13" fill="${hot ? hex(p.hotLit) : hex(p.soft)}" opacity="0.85"/>
    </g>`;
  });
  return `<g opacity="0.92">${rows.join('')}</g>`;
}

// A step list becomes an ascending path of blocks: the count is the message.
function drawSteps(p, rnd, count) {
  const steps = Math.min(Math.max(count, 3), 5);
  const blocks = [];
  const startX = 210;
  for (let i = 0; i < steps; i += 1) {
    const x = startX + i * 128;
    const size = 30 + i * 12;
    const y = 1000 - size;
    blocks.push(`<g filter="url(#shadow)">
      <rect x="${r2(x)}" y="${r2(y)}" width="${r2(size)}" height="${r2(size)}" rx="${r2(size * 0.28)}" fill="${i === steps - 1 ? hex(p.hot) : hex(p.primary)}" opacity="${i === steps - 1 ? 0.95 : 0.6 + i * 0.08}"/>
    </g>`);
    if (i < steps - 1) {
      blocks.push(`<line x1="${r2(x + size)}" y1="${r2(y + size / 2)}" x2="${r2(x + 128)}" y2="${r2(y + size / 2)}" stroke="${hex(p.hot)}" stroke-opacity="0.55" stroke-width="3" stroke-linecap="round"/>`);
    }
  }
  return `<g opacity="0.9">${blocks.join('')}</g>`;
}

// A calm arc keeps content-light pages from feeling empty.
function drawArc(p, rnd, count) {
  const rings = Math.min(Math.max(count, 2), 4);
  const cx = 500;
  const cy = 560;
  const arcs = [];
  for (let i = 0; i < rings; i += 1) {
    const radius = 150 + i * 78;
    const dash = 30 + i * 16;
    arcs.push(`<circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="${i === rings - 1 ? hex(p.hot) : WHITE}" stroke-opacity="${i === rings - 1 ? 0.5 : 0.16}" stroke-width="${i === rings - 1 ? 3 : 2}" stroke-dasharray="${dash} ${dash + 26}" transform="rotate(${r2(-18 + i * 12)} ${cx} ${cy})"/>`);
  }
  return `<g opacity="0.85">${arcs.join('')}</g>`;
}


function buildVisualSvg({ theme, motif, seed, style, index = 0, page = null, topic = '', direction = 'auto', role = 'content' }) {
  const motifId = normalizeMotif(motif) || 'spark';
  const styleId = resolveVisualStyle(style, index, seed || motifId, { topic, page, direction, theme });
  const rnd = seededRandom(seed);
  const palette = buildPalette(theme, styleId);
  const tokens = extractSceneTokens({ topic, page });
  const composition = selectComposition({ index, topic, seed, role });
  const structure = extractStructure(page);
  const variants = DRAWER_VARIANTS[motifId] || DRAWER_VARIANTS.spark;
  const drawer = variants[pickVariant(rnd, variants.length)];
  const iconId = selectIconId(page, motifId, topic);
  const iconBadge = renderIconBadge(composition.badge.x, composition.badge.y, composition.badge.r, iconId, palette, { shape: composition.badge.shape });
  const shift = composition.scale === 1 && !composition.dx && !composition.dy
    ? ''
    : ` transform="translate(${r2(composition.dx)} ${r2(composition.dy)}) translate(500 600) scale(${composition.scale}) translate(-500 -600)"`;
  // The structure layer sits behind the subject so the picture keeps depth.
  const structureLayer = motifId === 'flow' ? '' : drawStructureLayer(palette, rnd, structure, composition);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CANVAS_W} ${CANVAS_H}" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" role="img" aria-label="${motifLabel(motifId)}">
    ${svgDefs(palette)}
    ${styleCssLayer(palette, styleId)}
    ${backgroundLayer(palette, rnd, styleId)}
    ${specialAccents(palette, rnd, styleId)}
    ${structureLayer}
    <g class="scene-art"${shift}>${drawer(palette, rnd, tokens)}</g>
    ${iconBadge}
    ${frameLayer(palette, styleId, tokens)}
    ${accentDots(palette, rnd)}
  </svg>`;
}

function buildVisualHtml({ theme, page, index = 0, motif, seed, style, topic = '', direction = 'auto', variant = 0, previousStyle = '', role = 'content' }) {
  const chosen = normalizeMotif(motif) || selectMotif(page, index, '', topic);
  // The seed carries the page content fingerprint and the redraw variant, so
  // a rewritten page or a manual "redraw this page" always yields a new
  // composition while the same page stays reproducible.
  const svgSeed = seed || `${topic}|${pageFingerprint(page)}|${index}|${chosen}|v${variant}`;
  const chosenStyle = resolveVisualStyle(style, index, svgSeed, { topic, page, direction, theme }, previousStyle);
  const palette = buildPalette(theme, chosenStyle);
  const svg = buildVisualSvg({
    theme,
    motif: chosen,
    seed: svgSeed,
    style: chosenStyle,
    index,
    page,
    topic,
    direction,
    role
  });
  return {
    motif: chosen,
    style: chosenStyle,
    // The bare scene, for the PPTX to embed as a vector image. It carries the
    // canvas size so it can be used as a standalone <img> source.
    svg: svg.replace('width="100%" height="100%"', `width="${CANVAS_W}" height="${CANVAS_H}"`),
    html: `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8"><style>
html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:${hex(palette.deepA)};}
svg{display:block;width:100vw;height:100vh;}
</style></head><body>${svg}</body></html>`
  };
}

module.exports = {
  CANVAS_W,
  CANVAS_H,
  CANVAS_ASPECT,
  MOTIFS,
  MOTIF_IDS,
  VISUAL_STYLE_GROUPS,
  VISUAL_STYLES,
  CONCRETE_STYLES,
  normalizeMotif,
  normalizeVisualStyle,
  resolveVisualStyle,
  pageFingerprint,
  selectMotif,
  selectComposition,
  extractStructure,
  resolveDeckStyles,
  motifLabel,
  describeMotifGuides,
  buildVisualSvg,
  buildVisualHtml
};
