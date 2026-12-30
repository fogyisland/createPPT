// Semantic diagram engine. A page carries a tiny spec ({kind, variant, nodes})
// instead of a picture; the solvers below turn it into a neutral list of
// geometric shapes (inch coordinates on the 10 x 5.625 slide). Two thin
// painters (diagram-render.js) draw that list as native PPTX shapes and as an
// SVG for the live preview / raster fallback, so both always agree. The
// diagram-sketch.js module can post-process the same list into a hand-drawn
// look. Design inspired by the capability-table / solver split used by
// hugohe3/ppt-master (MIT): kind x variant x node-style x palette.
const { splitPointPrefix } = require('./slide-content');
const { fitFontSize, estimateTextHeight, headerBottom, CONTENT_W, MARGIN_X } = require('./slide-kit');
const { getCachedMermaid, mermaidElementsToShapes } = require('./mermaid-adapter');

const AREA_X = MARGIN_X;
const AREA_W = CONTENT_W;
const AREA_BOTTOM = 5.0;
const NODE_STYLES = ['card', 'solid', 'outline', 'pill-badge'];
const MAX_NODES = 8;

// kind -> variants (first one is the default), node-count limits and the
// title keywords that justify choosing the kind when the model gave no spec.
const KIND_DEFS = {
  cycle: { variants: ['ring', 'chain'], min: 3, max: 6, re: /循环|闭环|飞轮|迭代|PDCA|周期|反馈环|flywheel/i },
  hub: { variants: ['radial'], min: 3, max: 6, re: /生态|平台|枢纽|辐射|中枢|全景|赋能|ecosystem|hub/i },
  quadrant: { variants: ['grid'], min: 4, max: 4, re: /象限|矩阵|优先级|2\s*[x×]\s*2|quadrant|matrix/i },
  venn: { variants: ['venn'], min: 2, max: 3, re: /交集|重叠|融合|交叉|维恩|venn/i },
  tree: { variants: ['org', 'branch'], min: 3, max: 7, re: /组织|架构|拆解|分解|体系|层级结构|org|hierarchy/i },
  stairs: { variants: ['stairs', 'chevrons'], min: 3, max: 5, re: /路线|路径|阶梯|演进|进阶|成长|里程碑|roadmap|maturity/i },
  pyramid: { variants: ['pyramid'], min: 3, max: 5, re: /金字塔|层次模型|需求层次|pyramid/i },
  pillars: { variants: ['pillars'], min: 3, max: 5, re: /支柱|基石|支撑|保障体系|pillar/i },
  zigzag: { variants: ['zigzag'], min: 3, max: 6, re: /交替|波浪|里程碑|节点演进|zigzag/i },
  versus: { variants: ['split'], min: 2, max: 2, re: /优劣|正反|新旧|对比分析|versus/i },
  grid: { variants: ['cards'], min: 4, max: 6, re: /矩阵卡片|能力清单|核心特性|多维能力|grid/i },
  mermaid: { variants: ['mermaid'], min: 0, max: 0, re: /$^/ },
  infographic: { variants: ['infographic'], min: 0, max: 0, re: /$^/ },
  vega: { variants: ['vega'], min: 0, max: 0, re: /$^/ }
};
const KIND_IDS = Object.keys(KIND_DEFS);

// KIND_DEFS is a plain object literal, so a model-supplied kind of
// "constructor" or "__proto__" would resolve to an Object.prototype member
// instead of a missing key. Only own properties may name a diagram kind.
function kindDef(kind) {
  return Object.hasOwn(KIND_DEFS, kind) ? KIND_DEFS[kind] : null;
}

function clean(value, max) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function normalizeNode(raw) {
  if (raw == null) return null;
  if (typeof raw === 'string') {
    const parts = splitPointPrefix(raw);
    if (parts.hasPrefix) return { title: clean(parts.prefix, 16), body: clean(parts.detail, 70) };
    const text = clean(raw, 80);
    return text ? { title: '', body: text } : null;
  }
  if (typeof raw !== 'object') return null;
  const title = clean(raw.title ?? raw.label ?? raw.name ?? raw.heading ?? '', 16);
  const body = clean(raw.body ?? raw.desc ?? raw.description ?? raw.detail ?? raw.text ?? '', 70);
  if (!title && !body) return null;
  const node = { title, body };
  if (Array.isArray(raw.children)) {
    const kids = raw.children.map((kid) => clean(typeof kid === 'string' ? kid : (kid && (kid.title || kid.label || kid.name)) || '', 14)).filter(Boolean);
    if (kids.length) node.children = kids.slice(0, 3);
  }
  return node;
}

// Coerces whatever the model returned into a safe spec, or null.
function normalizeDiagramSpec(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const kind = clean(raw.kind ?? raw.type ?? '', 20).toLowerCase();
  const def = kindDef(kind);
  if (!def) return null;
  if (kind === 'mermaid') {
    const code = String(raw.code ?? raw.mermaid ?? raw.syntax ?? '').replace(/\r\n/g, '\n').trim().slice(0, 4000);
    if (!code) return null;
    const spec = { kind: 'mermaid', variant: 'mermaid', code, nodes: [] };
    if (Array.isArray(raw.elements)) spec.elements = raw.elements;
    return spec;
  }
  if (kind === 'infographic') {
    const syntax = String(raw.syntax ?? raw.dsl ?? raw.code ?? raw.infographic ?? '').replace(/\r\n/g, '\n').trim().slice(0, 6000);
    if (!syntax) return null;
    return { kind: 'infographic', variant: 'infographic', syntax, nodes: [] };
  }
  if (kind === 'vega') {
    // A Vega-Lite spec is a nested object; the model may send it as a string.
    let spec = raw.spec ?? raw.vega ?? raw.chart ?? null;
    if (typeof spec === 'string') {
      try {
        spec = JSON.parse(spec);
      } catch {
        return null;
      }
    }
    if (!spec || typeof spec !== 'object') return null;
    // A Vega-Lite mark is a string ("bar"), an object or a list of them.
    const mark = spec.mark;
    const hasMark = typeof mark === 'string'
      ? mark.length > 0
      : (Array.isArray(mark) ? mark.length > 0 : Boolean(mark && typeof mark === 'object'));
    if (!hasMark) return null;
    return { kind: 'vega', variant: 'vega', spec, nodes: [] };
  }
  const variant = clean(raw.variant ?? '', 20).toLowerCase();
  const nodes = (Array.isArray(raw.nodes) ? raw.nodes : []).map(normalizeNode).filter(Boolean).slice(0, MAX_NODES);
  const spec = { kind, variant: def.variants.includes(variant) ? variant : '', nodes };
  const center = clean(raw.center ?? '', 12);
  const overlap = clean(raw.overlap ?? '', 10);
  if (center) spec.center = center;
  if (overlap) spec.overlap = overlap;
  if (raw.axes && typeof raw.axes === 'object') {
    const pair = (v) => (Array.isArray(v) ? v.map((s) => clean(s, 8)).slice(0, 2) : []);
    const x = pair(raw.axes.x);
    const y = pair(raw.axes.y);
    if (x.length === 2 || y.length === 2) spec.axes = { x, y };
  }
  return spec;
}

function nodesFromItems(items) {
  return (Array.isArray(items) ? items : []).map(normalizeNode).filter(Boolean).slice(0, MAX_NODES);
}

function inferKind(page, items) {
  if (!Array.isArray(items) || items.length === 0) return '';
  if (items.some((text) => String(text).length > 72)) return '';
  const text = `${(page && page.title) || ''} ${(page && page.summary) || ''}`;
  for (const id of KIND_IDS) {
    const def = kindDef(id);
    if (def.re.test(text) && items.length >= def.min && items.length <= def.max) return id;
  }
  return '';
}

// Decides whether a page is drawn as a diagram: an explicit spec from the
// outline wins, otherwise a keyword hit on the title + a fitting item count.
function resolveDiagram(page, items) {
  const rawSpec = (page && page.diagram)
    || (page && page.mermaid ? { kind: 'mermaid', code: page.mermaid } : null)
    || (page && page.infographic ? { kind: 'infographic', syntax: page.infographic } : null);
  const explicit = normalizeDiagramSpec(rawSpec);
  if (explicit) {
    if (explicit.kind === 'mermaid' || explicit.kind === 'infographic' || explicit.kind === 'vega') return explicit;
    const def = kindDef(explicit.kind);
    const nodes = explicit.nodes.length ? explicit.nodes : nodesFromItems(items);
    if (nodes.length >= def.min && nodes.length <= def.max) return { ...explicit, nodes };
    if (nodes.length > def.max) return { ...explicit, nodes: nodes.slice(0, def.max) };
    return null;
  }
  const kind = inferKind(page, items);
  if (!kind) return null;
  return { kind, variant: '', nodes: nodesFromItems(items) };
}

function hashText(text) {
  let hash = 2166136261;
  const s = String(text || '');
  for (let i = 0; i < s.length; i += 1) {
    hash ^= s.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function diagramArea(hasSummary) {
  // The header bottom comes from slide-kit so the diagram can never overlap
  // the title block, whichever variant addHeader() drew.
  const top = headerBottom({ hasSummary }) + 0.05;
  return { x: AREA_X, y: top, w: AREA_W, h: AREA_BOTTOM - top };
}

function r3(v) {
  return Math.round(v * 1000) / 1000;
}

function palette(theme) {
  const primary = theme.primary;
  const secondary = theme.secondary || primary;
  const accent = theme.accentOnLight || theme.accent || primary;
  const text = theme.primaryText || primary;
  return {
    primary,
    secondary,
    accent,
    text,
    ink: theme.ink,
    muted: theme.muted,
    surface: theme.surfaceAlt || theme.surface || theme.bg,
    line: theme.line,
    onPrimary: theme.onPrimary || 'FFFFFF',
    bg: theme.bg,
    ramp: [primary, accent, secondary, text]
  };
}

// ---- canvas: tiny shape recorder with the primitives every solver uses ----

function createCanvas(theme, nodeStyle) {
  const p = palette(theme);
  const shapes = [];
  const cv = {
    p,
    shapes,
    nodeStyle,
    font: theme.font || '',
    numFont: theme.numFont || '',
    push(shape) { shapes.push(shape); return shape; },
    rect(o) { return cv.push({ t: 'rect', r: 0, ...o }); },
    ellipse(o) { return cv.push({ t: 'ellipse', ...o }); },
    poly(o) { return cv.push({ t: 'poly', ...o }); },
    path(o) { return cv.push({ t: 'path', ...o }); },
    line(o) { return cv.push({ t: 'line', lineW: 1.5, ...o }); },
    text(o) { return cv.push({ t: 'text', align: 'left', valign: 'middle', bold: false, ...o }); }
  };
  return cv;
}

function arrowHead(cv, from, to, color, size = 0.14) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const bx = to[0] - ux * size;
  const by = to[1] - uy * size;
  const hw = size * 0.5;
  cv.poly({
    pts: [[r3(to[0]), r3(to[1])], [r3(bx - uy * hw), r3(by + ux * hw)], [r3(bx + uy * hw), r3(by - ux * hw)]],
    fill: color, line: null
  });
}

function arrowLine(cv, x1, y1, x2, y2, color, w = 1.6) {
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const trim = 0.11;
  const ex = x2 - ((x2 - x1) / len) * trim;
  const ey = y2 - ((y2 - y1) / len) * trim;
  cv.line({ x1: r3(x1), y1: r3(y1), x2: r3(ex), y2: r3(ey), line: color, lineW: w });
  arrowHead(cv, [x1, y1], [x2, y2], color);
}

// Writes a title + body block that is guaranteed to fit its box.
function textBlock(cv, { x, y, w, h, title, body, tc, bc, align = 'left', valign = 'middle', titleSize = 14, bodySize = 11.5 }) {
  if (!title && !body) return;
  if (title && !body) {
    const size = fitFontSize(title, { width: w, height: h, fontSize: titleSize + 1, minSize: 9, lineSpacing: 1.1 });
    cv.text({ x, y, w, h, text: title, size, bold: true, color: tc, align, valign });
    return;
  }
  if (!title) {
    const size = fitFontSize(body, { width: w, height: h, fontSize: bodySize + 1, minSize: 8.5, lineSpacing: 1.2 });
    cv.text({ x, y, w, h, text: body, size, color: bc, align, valign });
    return;
  }
  const tSize = fitFontSize(title, { width: w, height: h * 0.45, fontSize: titleSize, minSize: 10, lineSpacing: 1.1 });
  const tH = Math.min(h * 0.5, estimateTextHeight(title, tSize, w, 1.1) + 0.04);
  const bH = Math.max(h - tH - 0.03, 0.2);
  const bSize = fitFontSize(body, { width: w, height: bH, fontSize: bodySize, minSize: 8.5, lineSpacing: 1.2 });
  const bodyUsed = Math.min(bH, estimateTextHeight(body, bSize, w, 1.2) + 0.03);
  const total = tH + 0.03 + bodyUsed;
  const startY = valign === 'middle' ? y + Math.max((h - total) / 2, 0) : y;
  cv.text({ x, y: startY, w, h: tH, text: title, size: tSize, bold: true, color: tc, align, valign: 'bottom' });
  cv.text({ x, y: startY + tH + 0.03, w, h: bodyUsed + 0.02, text: body, size: bSize, color: bc, align, valign: 'top' });
}

// One node as a card / solid block / outline box, depending on the deck-page
// node style. Returns the inner text rectangle so callers can add extras.
function nodeBox(cv, { x, y, w, h, node, index, radius = 0.1, align = 'left', shape = 'rect' }) {
  const p = cv.p;
  const style = cv.nodeStyle;
  const ramp = p.ramp[index % p.ramp.length];
  const geom = shape === 'ellipse' ? { t: 'ellipse' } : { t: 'rect', r: radius };
  let tc = p.text;
  let bc = p.ink;
  let inset = 0.14;
  if (style === 'solid') {
    const fill = index % 2 === 0 ? p.primary : p.secondary;
    cv.push({ ...geom, x, y, w, h, fill, line: null });
    tc = p.onPrimary;
    bc = p.onPrimary;
  } else if (style === 'outline') {
    cv.push({ ...geom, x, y, w, h, fill: p.bg, line: ramp, lineW: 1.6 });
    tc = index % 2 === 0 ? p.text : p.accent;
  } else if (style === 'pill-badge') {
    cv.push({ ...geom, x, y, w, h, fill: p.surface, line: p.line, lineW: 0.75 });
    const bw = 0.34;
    const bh = 0.24;
    if (shape === 'rect') {
      cv.rect({ x: x + 0.1, y: y + 0.08, w: bw, h: bh, r: bh / 2, fill: ramp, line: null });
      cv.text({ x: x + 0.1, y: y + 0.08, w: bw, h: bh, text: String(index + 1).padStart(2, '0'), size: 9, bold: true, color: p.onPrimary, align: 'center', font: 'num' });
      inset = 0.52;
    }
  } else {
    cv.push({ ...geom, x, y, w, h, fill: p.surface, line: p.line, lineW: 0.75 });
    if (shape === 'rect' && align === 'left') {
      cv.rect({ x: x + 0.02, y: y + 0.1, w: 0.06, h: Math.max(h - 0.2, 0.1), fill: ramp, line: null });
      inset = 0.24;
    }
  }
  const box = { x: x + inset, y: y + 0.05, w: Math.max(w - inset - 0.12, 0.3), h: Math.max(h - 0.1, 0.2) };
  textBlock(cv, { ...box, title: node.title, body: node.body, tc, bc, align });
  return box;
}

function connectorColor(cv) {
  return cv.p.muted;
}

function arcPoint(cx, cy, rx, ry, a) {
  return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
}

function insideRect(pt, rect, pad) {
  return pt[0] > rect.x - pad && pt[0] < rect.x + rect.w + pad && pt[1] > rect.y - pad && pt[1] < rect.y + rect.h + pad;
}

// ---- solvers ----

function solveCycleRing(cv, { area: A, nodes, spec, title }) {
  const n = nodes.length;
  const cw = Math.min(2.3, A.w / 3.3);
  const ch = Math.min(1.0, A.h / 2.9);
  const cx = A.x + A.w / 2;
  const cy = A.y + A.h / 2;
  const rx = (A.w - cw) / 2;
  const ry = (A.h - ch) / 2;
  const angles = nodes.map((_, i) => -Math.PI / 2 + (i * 2 * Math.PI) / n);
  const rects = angles.map((a) => {
    const [px, py] = arcPoint(cx, cy, rx, ry, a);
    return { x: px - cw / 2, y: py - ch / 2, w: cw, h: ch };
  });
  angles.forEach((a, i) => {
    const next = (i + 1) % n;
    const aEnd = a + (2 * Math.PI) / n;
    let t0 = a;
    while (t0 < aEnd && insideRect(arcPoint(cx, cy, rx, ry, t0), rects[i], 0.08)) t0 += 0.01;
    let t1 = aEnd;
    while (t1 > t0 && insideRect(arcPoint(cx, cy, rx, ry, t1), rects[next], 0.08)) t1 -= 0.01;
    if (t1 - t0 < 0.08) return;
    const pts = [];
    for (let k = 0; k <= 14; k += 1) {
      const pt = arcPoint(cx, cy, rx, ry, t0 + ((t1 - t0) * k) / 14);
      pts.push([r3(pt[0]), r3(pt[1])]);
    }
    cv.path({ d: pts.map((pt, k) => [k === 0 ? 'M' : 'L', pt[0], pt[1]]), line: cv.p.accent, lineW: 1.8, fill: null });
    arrowHead(cv, pts[pts.length - 2], pts[pts.length - 1], cv.p.accent);
  });
  const d = Math.min(1.55, ry * 1.5, rx * 0.8);
  const label = spec.center || title;
  if (cv.nodeStyle === 'solid') {
    cv.ellipse({ x: cx - d / 2, y: cy - d / 2, w: d, h: d, fill: cv.p.primary, line: null });
  } else {
    cv.ellipse({ x: cx - d / 2, y: cy - d / 2, w: d, h: d, fill: cv.p.surface, line: cv.p.primary, lineW: 1.6 });
  }
  textBlock(cv, {
    x: cx - d * 0.38, y: cy - d * 0.3, w: d * 0.76, h: d * 0.6, title: label, body: '',
    tc: cv.nodeStyle === 'solid' ? cv.p.onPrimary : cv.p.text, bc: cv.p.ink, align: 'center'
  });
  nodes.forEach((node, i) => nodeBox(cv, { ...rects[i], node, index: i }));
}

function solveCycleChain(cv, { area: A, nodes, spec }) {
  const n = nodes.length;
  const gap = 0.4;
  const cw = (A.w - gap * (n - 1)) / n;
  const ch = Math.min(1.7, A.h - 0.95);
  const y = A.y + 0.05;
  const colX = (i) => A.x + i * (cw + gap);
  for (let i = 0; i < n - 1; i += 1) {
    arrowLine(cv, colX(i) + cw + 0.05, y + ch / 2, colX(i + 1) - 0.05, y + ch / 2, cv.p.accent, 1.8);
  }
  const loopY = y + ch + 0.5;
  const startX = colX(n - 1) + cw / 2;
  const endX = colX(0) + cw / 2;
  cv.path({
    d: [['M', r3(startX), r3(y + ch + 0.04)], ['L', r3(startX), r3(loopY)], ['L', r3(endX), r3(loopY)], ['L', r3(endX), r3(y + ch + 0.2)]],
    line: cv.p.accent, lineW: 1.8, fill: null
  });
  arrowHead(cv, [endX, loopY], [endX, y + ch + 0.05], cv.p.accent);
  if (spec.center) {
    const w = Math.min(2.4, Math.abs(startX - endX) * 0.6);
    cv.rect({ x: (startX + endX) / 2 - w / 2, y: loopY - 0.14, w, h: 0.28, fill: cv.p.bg, line: null, r: 0.06 });
    cv.text({ x: (startX + endX) / 2 - w / 2, y: loopY - 0.14, w, h: 0.28, text: spec.center, size: 11, bold: true, color: cv.p.text, align: 'center' });
  }
  nodes.forEach((node, i) => nodeBox(cv, { x: colX(i), y, w: cw, h: ch, node, index: i }));
}

function solveHub(cv, { area: A, nodes, spec, title }) {
  const n = nodes.length;
  const cw = Math.min(2.4, A.w / 3.4);
  const ch = n <= 4 ? Math.min(1.0, A.h / 2.6) : Math.min(0.9, A.h / 3.0);
  const cx = A.x + A.w / 2;
  const cy = A.y + A.h / 2;
  const rx = (A.w - cw) / 2;
  const ry = (A.h - ch) / 2;
  const start = n % 2 === 1 ? -Math.PI / 2 : -Math.PI / 2 + Math.PI / n;
  const centers = nodes.map((_, i) => arcPoint(cx, cy, rx, ry, start + (i * 2 * Math.PI) / n));
  centers.forEach((c) => cv.line({ x1: r3(cx), y1: r3(cy), x2: r3(c[0]), y2: r3(c[1]), line: cv.p.accent, lineW: 1.6 }));
  const d = Math.min(1.7, A.h * 0.52);
  const solid = cv.nodeStyle === 'solid';
  cv.ellipse({
    x: cx - d / 2, y: cy - d / 2, w: d, h: d,
    fill: solid ? cv.p.primary : cv.p.surface, line: solid ? null : cv.p.primary, lineW: 2
  });
  textBlock(cv, {
    x: cx - d * 0.38, y: cy - d * 0.3, w: d * 0.76, h: d * 0.6, title: spec.center || title, body: '',
    tc: solid ? cv.p.onPrimary : cv.p.text, bc: cv.p.ink, align: 'center'
  });
  nodes.forEach((node, i) => nodeBox(cv, { x: centers[i][0] - cw / 2, y: centers[i][1] - ch / 2, w: cw, h: ch, node, index: i }));
}

function solveQuadrant(cv, { area: A, nodes, spec }) {
  const left = 0.4;
  const bottom = 0.36;
  const gap = 0.14;
  const gw = A.w - left;
  const gh = A.h - bottom;
  const cw = (gw - gap) / 2;
  const ch = (gh - gap) / 2;
  const gx = A.x + left;
  const order = [[0, 0], [1, 0], [0, 1], [1, 1]];
  nodes.slice(0, 4).forEach((node, i) => {
    const [col, row] = order[i];
    const x = gx + col * (cw + gap);
    const y = A.y + row * (ch + gap);
    const tint = cv.p.ramp[i % cv.p.ramp.length];
    if (cv.nodeStyle === 'solid') {
      cv.rect({ x, y, w: cw, h: ch, r: 0.1, fill: i % 2 === 0 ? cv.p.primary : cv.p.secondary, line: null });
      textBlock(cv, { x: x + 0.16, y: y + 0.08, w: cw - 0.32, h: ch - 0.16, title: node.title, body: node.body, tc: cv.p.onPrimary, bc: cv.p.onPrimary });
    } else {
      cv.rect({ x, y, w: cw, h: ch, r: 0.1, fill: tint, fillAlpha: 0.12, line: tint, lineW: cv.nodeStyle === 'outline' ? 1.6 : 0.75 });
      textBlock(cv, { x: x + 0.16, y: y + 0.08, w: cw - 0.32, h: ch - 0.16, title: node.title, body: node.body, tc: cv.p.text, bc: cv.p.ink });
    }
  });
  const axisColor = cv.p.muted;
  arrowLine(cv, gx - 0.12, A.y + gh + 0.1, gx + gw, A.y + gh + 0.1, axisColor, 1.4);
  arrowLine(cv, gx - 0.12, A.y + gh + 0.1, gx - 0.12, A.y, axisColor, 1.4);
  const axes = spec.axes || { x: [], y: [] };
  if (axes.x && axes.x.length === 2) {
    cv.text({ x: gx, y: A.y + gh + 0.14, w: 1.6, h: 0.22, text: axes.x[0], size: 10, color: cv.p.muted });
    cv.text({ x: gx + gw - 1.6, y: A.y + gh + 0.14, w: 1.6, h: 0.22, text: axes.x[1], size: 10, color: cv.p.muted, align: 'right' });
  }
  if (axes.y && axes.y.length === 2) {
    cv.text({ x: A.x, y: A.y, w: 0.34, h: 1.0, text: axes.y[1], size: 10, color: cv.p.muted, align: 'center', valign: 'top' });
    cv.text({ x: A.x, y: A.y + gh - 1.0, w: 0.34, h: 1.0, text: axes.y[0], size: 10, color: cv.p.muted, align: 'center', valign: 'bottom' });
  }
}

function solveVenn(cv, { area: A, nodes, spec }) {
  const n = Math.min(nodes.length, 3);
  const lw = A.w * 0.56;
  const lcx = A.x + lw / 2;
  const lcy = A.y + A.h / 2;
  const D = n === 2 ? Math.min(A.h * 0.95, lw / 1.7) : Math.min(A.h / 1.56, lw / 1.7);
  const s = D * 0.62;
  const centers = n === 2
    ? [[lcx - s / 2, lcy], [lcx + s / 2, lcy]]
    : [[lcx - s / 2, lcy + s * 0.433], [lcx + s / 2, lcy + s * 0.433], [lcx, lcy - s * 0.433]];
  const ctr = centers.reduce((a, c) => [a[0] + c[0] / n, a[1] + c[1] / n], [0, 0]);
  centers.forEach((c, i) => {
    const color = cv.p.ramp[i % cv.p.ramp.length];
    cv.ellipse({ x: c[0] - D / 2, y: c[1] - D / 2, w: D, h: D, fill: color, fillAlpha: cv.nodeStyle === 'solid' ? 0.4 : 0.26, line: color, lineW: 1.8 });
  });
  centers.forEach((c, i) => {
    const dx = c[0] - ctr[0];
    const dy = c[1] - ctr[1];
    const len = Math.hypot(dx, dy) || 1;
    const px = c[0] + (dx / len) * D * (n === 2 ? 0.2 : 0.26);
    const py = c[1] + (dy / len) * D * (n === 2 ? 0.0 : 0.26);
    const w = D * 0.46;
    textBlock(cv, { x: px - w / 2, y: py - 0.3, w, h: 0.6, title: nodes[i].title || nodes[i].body.slice(0, 6), body: '', tc: cv.p.ink, bc: cv.p.ink, align: 'center', titleSize: 13 });
  });
  if (spec.overlap) {
    textBlock(cv, { x: ctr[0] - 0.5, y: ctr[1] - 0.22, w: 1.0, h: 0.44, title: spec.overlap, body: '', tc: cv.p.text, bc: cv.p.ink, align: 'center', titleSize: 11 });
  }
  const lx = A.x + lw + 0.3;
  const lwid = A.w - lw - 0.3;
  const rowH = Math.min(0.95, A.h / n);
  const top = A.y + (A.h - rowH * n) / 2;
  nodes.slice(0, n).forEach((node, i) => {
    const y = top + i * rowH;
    cv.ellipse({ x: lx, y: y + rowH / 2 - 0.08, w: 0.16, h: 0.16, fill: cv.p.ramp[i % cv.p.ramp.length], line: null });
    textBlock(cv, { x: lx + 0.28, y, w: lwid - 0.28, h: rowH, title: node.title, body: node.body, tc: cv.p.text, bc: cv.p.ink });
  });
}

function elbowTreeOrg(cv, { area: A, nodes }) {
  const root = nodes[0];
  const kids = nodes.slice(1);
  const n = kids.length;
  const hasGrand = kids.some((k) => k.children && k.children.length);
  const rootW = Math.min(3.0, A.w * 0.4);
  const rootH = hasGrand ? 0.7 : 0.85;
  const cx = A.x + A.w / 2;
  const gapY = hasGrand ? 0.5 : 0.7;
  const kidY = A.y + rootH + gapY;
  const gap = 0.2;
  const kw = Math.min(2.2, (A.w - gap * (n - 1)) / n);
  const total = kw * n + gap * (n - 1);
  const x0 = cx - total / 2;
  const kidH = hasGrand ? 0.72 : Math.min(1.4, A.y + A.h - kidY);
  const midY = A.y + rootH + gapY / 2;
  const color = connectorColor(cv);
  const kidCx = kids.map((_, i) => x0 + i * (kw + gap) + kw / 2);
  cv.line({ x1: r3(cx), y1: r3(A.y + rootH), x2: r3(cx), y2: r3(midY), line: color });
  if (n > 1) cv.line({ x1: r3(kidCx[0]), y1: r3(midY), x2: r3(kidCx[n - 1]), y2: r3(midY), line: color });
  kidCx.forEach((x) => cv.line({ x1: r3(x), y1: r3(midY), x2: r3(x), y2: r3(kidY), line: color }));
  nodeBox(cv, { x: cx - rootW / 2, y: A.y, w: rootW, h: rootH, node: root, index: 0, align: 'center' });
  kids.forEach((kid, i) => {
    const x = x0 + i * (kw + gap);
    nodeBox(cv, { x, y: kidY, w: kw, h: kidH, node: kid, index: i + 1, align: 'center' });
    (kid.children || []).slice(0, 2).forEach((name, k) => {
      const py = kidY + kidH + 0.16 + k * 0.4;
      if (py + 0.34 > A.y + A.h + 0.05) return;
      cv.line({ x1: r3(x + kw / 2), y1: r3(py - 0.16), x2: r3(x + kw / 2), y2: r3(py), line: color, lineW: 1 });
      cv.rect({ x: x + 0.12, y: py, w: kw - 0.24, h: 0.34, r: 0.17, fill: cv.p.surface, line: cv.p.line, lineW: 0.75 });
      textBlock(cv, { x: x + 0.2, y: py, w: kw - 0.4, h: 0.34, title: name, body: '', tc: cv.p.ink, bc: cv.p.ink, align: 'center', titleSize: 10.5 });
    });
  });
}

function solveTreeBranch(cv, { area: A, nodes }) {
  const root = nodes[0];
  const kids = nodes.slice(1);
  const n = kids.length;
  const rootW = 2.1;
  const rootH = Math.min(1.3, A.h * 0.4);
  const rowGap = 0.14;
  const rowH = Math.min(0.82, (A.h - rowGap * (n - 1)) / n);
  const total = rowH * n + rowGap * (n - 1);
  const top = A.y + (A.h - total) / 2;
  const kx = A.x + A.w * 0.4;
  const kw = A.w - A.w * 0.4;
  const busX = A.x + rootW + (kx - A.x - rootW) / 2;
  const cy = A.y + A.h / 2;
  const color = connectorColor(cv);
  cv.line({ x1: r3(A.x + rootW), y1: r3(cy), x2: r3(busX), y2: r3(cy), line: color });
  cv.line({ x1: r3(busX), y1: r3(top + rowH / 2), x2: r3(busX), y2: r3(top + (n - 1) * (rowH + rowGap) + rowH / 2), line: color });
  kids.forEach((kid, i) => {
    const y = top + i * (rowH + rowGap);
    cv.line({ x1: r3(busX), y1: r3(y + rowH / 2), x2: r3(kx), y2: r3(y + rowH / 2), line: color });
    nodeBox(cv, { x: kx, y, w: kw, h: rowH, node: kid, index: i + 1 });
  });
  nodeBox(cv, { x: A.x, y: cy - rootH / 2, w: rootW, h: rootH, node: root, index: 0, align: 'center' });
}

function solveStairs(cv, { area: A, nodes }) {
  const n = nodes.length;
  const gap = 0.12;
  const w = (A.w - gap * (n - 1)) / n;
  nodes.forEach((node, i) => {
    const h = A.h * (0.45 + (0.55 * (i + 1)) / n);
    const x = A.x + i * (w + gap);
    const y = A.y + A.h - h;
    const ramp = cv.p.ramp[i % cv.p.ramp.length];
    let tc = cv.p.text;
    let bc = cv.p.ink;
    if (cv.nodeStyle === 'solid') {
      cv.rect({ x, y, w, h, r: 0.08, fill: i === n - 1 ? cv.p.secondary : cv.p.primary, line: null });
      tc = cv.p.onPrimary;
      bc = cv.p.onPrimary;
    } else if (cv.nodeStyle === 'outline') {
      cv.rect({ x, y, w, h, r: 0.08, fill: cv.p.bg, line: ramp, lineW: 1.6 });
    } else {
      cv.rect({ x, y, w, h, r: 0.08, fill: cv.p.surface, line: cv.p.line, lineW: 0.75 });
      cv.rect({ x, y, w, h: 0.07, r: 0, fill: ramp, line: null });
    }
    cv.text({ x: x + 0.14, y: y + 0.12, w: w - 0.28, h: 0.34, text: String(i + 1).padStart(2, '0'), size: 17, bold: true, color: cv.nodeStyle === 'solid' ? cv.p.onPrimary : ramp, font: 'num' });
    textBlock(cv, { x: x + 0.14, y: y + 0.5, w: w - 0.28, h: h - 0.58, title: node.title, body: node.body, tc, bc, valign: 'top' });
  });
}

function solveChevrons(cv, { area: A, nodes }) {
  const n = nodes.length;
  const overlap = 0.18;
  const w = (A.w + overlap * (n - 1)) / n;
  const h = 0.95;
  const notch = 0.3;
  nodes.forEach((node, i) => {
    const x = A.x + i * (w - overlap);
    const y = A.y + 0.1;
    const pts = [[x, y], [x + w - notch, y], [x + w, y + h / 2], [x + w - notch, y + h], [x, y + h]];
    if (i > 0) pts.push([x + notch, y + h / 2]);
    const ramp = cv.p.ramp[i % cv.p.ramp.length];
    const solid = cv.nodeStyle === 'solid';
    cv.poly({
      pts: pts.map((pt) => [r3(pt[0]), r3(pt[1])]),
      fill: solid ? (i % 2 === 0 ? cv.p.primary : cv.p.secondary) : (cv.nodeStyle === 'outline' ? cv.p.bg : cv.p.surface),
      line: solid ? null : ramp, lineW: cv.nodeStyle === 'outline' ? 1.6 : 1
    });
    textBlock(cv, {
      x: x + (i > 0 ? notch + 0.05 : 0.15), y, w: w - notch * 2 - 0.1, h, title: node.title || String(i + 1), body: '',
      tc: solid ? cv.p.onPrimary : cv.p.text, bc: cv.p.ink, align: 'center', titleSize: 14
    });
    const bx = x + (i > 0 ? notch * 0.6 : 0.05);
    cv.rect({ x: bx + 0.05, y: y + h + 0.22, w: 0.4, h: 0.05, fill: ramp, line: null });
    cv.text({ x: bx, y: y + h + 0.34, w: w - notch, h: Math.max(A.h - h - 0.6, 0.5), text: node.body || '', size: fitFontSize(node.body || '', { width: w - notch, height: Math.max(A.h - h - 0.6, 0.5), fontSize: 12, minSize: 9, lineSpacing: 1.25 }), color: cv.p.ink, valign: 'top' });
  });
}

function solvePyramid(cv, { area: A, nodes }) {
  const n = nodes.length;
  const base = Math.min(A.w * 0.5, A.h * 1.5);
  const cx = A.x + base / 2;
  const gap = 0.06;
  const lh = (A.h - gap * (n - 1)) / n;
  const widthAt = (y) => (base * (y - A.y)) / A.h;
  const labelX = A.x + base + 0.6;
  nodes.forEach((node, i) => {
    const yt = A.y + i * (lh + gap);
    const yb = yt + lh;
    const wt = widthAt(yt);
    const wb = widthAt(yb);
    const pts = i === 0
      ? [[cx, yt], [cx + wb / 2, yb], [cx - wb / 2, yb]]
      : [[cx - wt / 2, yt], [cx + wt / 2, yt], [cx + wb / 2, yb], [cx - wb / 2, yb]];
    const ramp = cv.p.ramp[i % cv.p.ramp.length];
    const alpha = 0.7 + (0.3 * i) / Math.max(n - 1, 1);
    let numColor = cv.p.text;
    if (cv.nodeStyle === 'solid') {
      cv.poly({ pts: pts.map((q) => [r3(q[0]), r3(q[1])]), fill: cv.p.primary, fillAlpha: alpha, line: null });
      numColor = cv.p.onPrimary;
    } else if (cv.nodeStyle === 'outline') {
      cv.poly({ pts: pts.map((q) => [r3(q[0]), r3(q[1])]), fill: cv.p.bg, line: ramp, lineW: 1.6 });
    } else {
      cv.poly({ pts: pts.map((q) => [r3(q[0]), r3(q[1])]), fill: cv.p.surface, line: ramp, lineW: 1 });
    }
    cv.text({ x: cx - 0.3, y: yt + lh * (i === 0 ? 0.45 : 0.2), w: 0.6, h: lh * (i === 0 ? 0.5 : 0.6), text: String(i + 1), size: 15, bold: true, color: numColor, align: 'center', font: 'num' });
    const midY = (yt + yb) / 2;
    cv.line({ x1: r3(cx + widthAt(midY) / 2 + 0.06), y1: r3(midY), x2: r3(labelX - 0.1), y2: r3(midY), line: cv.p.line, lineW: 1, dash: true });
    textBlock(cv, { x: labelX, y: yt, w: A.x + A.w - labelX, h: lh, title: node.title, body: node.body, tc: cv.p.text, bc: cv.p.ink });
  });
}

function solvePillars(cv, { area: A, nodes, spec, title }) {
  const n = nodes.length;
  const roofH = 0.5;
  const beamH = 0.36;
  const baseH = 0.2;
  const cx = A.x + A.w / 2;
  cv.poly({ pts: [[A.x, A.y + roofH], [cx, A.y], [A.x + A.w, A.y + roofH]].map((q) => [r3(q[0]), r3(q[1])]), fill: cv.p.primary, line: null });
  cv.rect({ x: A.x, y: A.y + roofH + 0.04, w: A.w, h: beamH, r: 0, fill: cv.p.secondary, line: null });
  cv.text({ x: A.x + 0.2, y: A.y + roofH + 0.04, w: A.w - 0.4, h: beamH, text: spec.center || title, size: 13, bold: true, color: cv.p.onPrimary, align: 'center' });
  const top = A.y + roofH + beamH + 0.12;
  const bottom = A.y + A.h - baseH - 0.05;
  const gap = 0.22;
  const w = (A.w - 0.3 - gap * (n - 1)) / n;
  nodes.forEach((node, i) => {
    const x = A.x + 0.15 + i * (w + gap);
    const ramp = cv.p.ramp[i % cv.p.ramp.length];
    cv.rect({ x: x - 0.05, y: top, w: w + 0.1, h: 0.1, r: 0, fill: ramp, line: null });
    const bx = x;
    const by = top + 0.1;
    const bh = bottom - by;
    let tc = cv.p.text;
    let bc = cv.p.ink;
    if (cv.nodeStyle === 'solid') {
      cv.rect({ x: bx, y: by, w, h: bh, r: 0, fill: i % 2 === 0 ? cv.p.primary : cv.p.secondary, line: null });
      tc = cv.p.onPrimary;
      bc = cv.p.onPrimary;
    } else {
      cv.rect({ x: bx, y: by, w, h: bh, r: 0, fill: cv.nodeStyle === 'outline' ? cv.p.bg : cv.p.surface, line: ramp, lineW: cv.nodeStyle === 'outline' ? 1.6 : 0.75 });
    }
    textBlock(cv, { x: bx + 0.1, y: by + 0.08, w: w - 0.2, h: bh - 0.16, title: node.title, body: node.body, tc, bc, align: 'center', valign: 'top' });
  });
  cv.rect({ x: A.x, y: A.y + A.h - baseH, w: A.w, h: baseH, r: 0, fill: cv.p.primary, line: null });
}

function solveZigzag(cv, { area: A, nodes }) {
  const n = nodes.length;
  const gap = 0.14;
  const cw = (A.w - gap * (n - 1)) / n;
  const cy = A.y + A.h / 2;
  const ch = Math.min(1.15, (A.h - 0.56) / 2);
  const dot = 0.24;
  const firstCx = A.x + cw / 2;
  const lastCx = A.x + (n - 1) * (cw + gap) + cw / 2;
  cv.line({ x1: r3(firstCx), y1: r3(cy), x2: r3(lastCx), y2: r3(cy), line: cv.p.line, lineW: 2 });
  nodes.forEach((node, i) => {
    const x = A.x + i * (cw + gap);
    const cx = x + cw / 2;
    const top = i % 2 === 0;
    const y = top ? cy - 0.22 - ch : cy + 0.22;
    const ramp = cv.p.ramp[i % cv.p.ramp.length];
    cv.line({ x1: r3(cx), y1: r3(cy), x2: r3(cx), y2: r3(top ? y + ch : y), line: ramp, lineW: 1.5 });
    cv.ellipse({ x: cx - dot / 2, y: cy - dot / 2, w: dot, h: dot, fill: ramp, line: cv.p.bg, lineW: 1.5 });
    nodeBox(cv, { x, y, w: cw, h: ch, node, index: i });
  });
}

function solveVersus(cv, { area: A, nodes }) {
  const gap = 0.7;
  const cw = (A.w - gap) / 2;
  const cx = A.x + A.w / 2;
  const cy = A.y + A.h / 2;
  nodes.slice(0, 2).forEach((node, i) => {
    const x = i === 0 ? A.x : A.x + cw + gap;
    const ramp = i === 0 ? cv.p.primary : cv.p.accent;
    cv.rect({ x, y: A.y, w: cw, h: A.h, r: 0.12, fill: cv.p.surface, line: ramp, lineW: 1.2 });
    cv.rect({ x, y: A.y, w: cw, h: 0.56, r: 0.12, fill: ramp, line: null });
    cv.text({ x: x + 0.18, y: A.y + 0.04, w: cw - 0.36, h: 0.48, text: node.title || (i === 0 ? '方案 A' : '方案 B'), size: 15, bold: true, color: cv.p.onPrimary, align: 'center' });
    const bullets = (node.children && node.children.length ? node.children : String(node.body || '').split(/[；;。\n]+/)).map((s) => s.trim()).filter(Boolean).slice(0, 4);
    const rowH = Math.min(0.62, (A.h - 0.76) / Math.max(bullets.length, 1));
    bullets.forEach((line, k) => {
      const ry = A.y + 0.68 + k * rowH;
      cv.ellipse({ x: x + 0.2, y: ry + rowH / 2 - 0.05, w: 0.1, h: 0.1, fill: ramp, line: null });
      textBlock(cv, { x: x + 0.4, y: ry, w: cw - 0.56, h: rowH, title: '', body: line, tc: cv.p.text, bc: cv.p.ink, bodySize: 12 });
    });
  });
  const d = 0.58;
  cv.ellipse({ x: cx - d / 2, y: cy - d / 2, w: d, h: d, fill: cv.p.secondary, line: cv.p.bg, lineW: 2 });
  cv.text({ x: cx - d / 2, y: cy - d / 2, w: d, h: d, text: 'VS', size: 13, bold: true, color: cv.p.onPrimary, align: 'center', font: 'num' });
}

function solveGrid(cv, { area: A, nodes }) {
  const n = nodes.length;
  const cols = n <= 4 ? 2 : 3;
  const rows = Math.ceil(n / cols);
  const gapX = 0.2;
  const gapY = 0.18;
  const cw = (A.w - gapX * (cols - 1)) / cols;
  const ch = (A.h - gapY * (rows - 1)) / rows;
  nodes.forEach((node, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = A.x + col * (cw + gapX);
    const y = A.y + row * (ch + gapY);
    nodeBox(cv, { x, y, w: cw, h: ch, node, index: i });
  });
}

const SOLVERS = {
  'cycle/ring': solveCycleRing,
  'cycle/chain': solveCycleChain,
  'hub/radial': solveHub,
  'quadrant/grid': solveQuadrant,
  'venn/venn': solveVenn,
  'tree/org': elbowTreeOrg,
  'tree/branch': solveTreeBranch,
  'stairs/stairs': solveStairs,
  'stairs/chevrons': solveChevrons,
  'pyramid/pyramid': solvePyramid,
  'pillars/pillars': solvePillars,
  'zigzag/zigzag': solveZigzag,
  'versus/split': solveVersus,
  'grid/cards': solveGrid
};

// Page-aware choices: variant and node style rotate with the slide number, so
// neighbouring pages never share the same look while the same page renders
// identically in preview and export.
function pickVariant(spec, pageNum) {
  const def = kindDef(spec.kind);
  if (!def) return '';
  if (spec.variant) return spec.variant;
  return def.variants[Math.abs(Number(pageNum) || 0) % def.variants.length];
}

function pickNodeStyle(spec, pageNum, title) {
  const offset = hashText(`${spec.kind}|${title || ''}`) % NODE_STYLES.length;
  return NODE_STYLES[(Math.abs(Number(pageNum) || 0) + offset) % NODE_STYLES.length];
}

function buildDiagramShapes({ spec, theme, pageNum = 0, title = '', hasSummary = false }) {
  if (!spec || !kindDef(spec.kind)) return null;
  if (spec.kind === 'mermaid') {
    const elements = spec.elements || getCachedMermaid(spec.code);
    const area = diagramArea(hasSummary);
    const shapes = mermaidElementsToShapes(elements, theme, area);
    if (!shapes || !shapes.length) return null;
    return { kind: 'mermaid', variant: 'mermaid', nodeStyle: 'mermaid', shapes, seed: hashText(`${title}|${pageNum}`) || 1 };
  }
  const variant = pickVariant(spec, pageNum);
  const solver = SOLVERS[`${spec.kind}/${variant}`];
  if (!solver || !spec.nodes || spec.nodes.length === 0) return null;
  const nodeStyle = pickNodeStyle(spec, pageNum, title);
  const cv = createCanvas(theme, nodeStyle);
  const area = diagramArea(hasSummary);
  solver(cv, { area, nodes: spec.nodes, spec, title: String(title || '').slice(0, 12) });
  return { kind: spec.kind, variant, nodeStyle, shapes: cv.shapes, seed: hashText(`${title}|${pageNum}`) || 1 };
}

module.exports = {
  KIND_IDS,
  normalizeDiagramSpec,
  resolveDiagram,
  diagramArea,
  buildDiagramShapes,
  describeDiagramKinds
};

function describeDiagramKinds() {
  const hints = {
    cycle: '循环/闭环/迭代（3-6 个节点）',
    hub: '中心 + 辐射的能力/生态（3-6 个）',
    quadrant: '四象限/矩阵（恰好 4 个，可带 axes:{x:["低","高"],y:["低","高"]}）',
    venn: '交集/融合（2-3 个，可带 overlap 交集名称）',
    tree: '组织/拆解（nodes[0] 为根，其余为分支，可带 children:["子项"]）',
    stairs: '阶段演进/路线图（3-5 个）',
    pyramid: '层次模型（3-5 个，从塔尖到塔基）',
    pillars: '支柱/基石（3-5 个，可带 center 作屋顶标题）',
    zigzag: '交错演进/里程碑（3-6 个，上下错落排列）',
    versus: '双侧对比（恰好 2 个，可带 children 数组列要点）',
    grid: '多维能力网格（4-6 个）',
    mermaid: '复杂流程/时序/状态/类/ER图（传 {"kind":"mermaid","code":"flowchart LR\\nA-->B"}；'
      + 'code 必须以 flowchart LR / graph TD / sequenceDiagram 等图声明开头，箭头只用 --> 或 -.-> 或 ==>，不要用 -->>）',
    // The template catalogue lives in its own module: it is long, and it is
    // verified against the installed @antv/infographic by a test.
    infographic: '复杂信息图（传 {"kind":"infographic","syntax":"infographic <模板 id>\\ndata\\n..."}，模板与数据键见信息图一节）',
    vega: '高级数据图（treemap / heatmap / waterfall / boxplot / dumbbell / 雷达等，Vega-Lite 语法，'
      + '传 {"kind":"vega","spec":{"mark":"treemap","data":{"values":[…]},"encoding":{…}}}；'
      + '仅在原生图表（柱 / 折线 / 饼 / 环）表达不了时使用，输出为图片、不可在 PowerPoint 内编辑）'
  };
  return KIND_IDS.map((id) => `- ${id}：${hints[id]}`).join('\n');
}
