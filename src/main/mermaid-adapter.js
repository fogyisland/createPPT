// Converts Mermaid diagram syntax into neutral diagram-engine shapes via
// @excalidraw/mermaid-to-excalidraw (MIT). Layout happens in pure JS (pele);
// linkedom provides the minimal DOMParser/document shim needed in Electron main.
//
// The bundled parser only knows a subset of Mermaid, and it fails silently:
// a diagram that cannot be parsed simply disappears from the preview. The
// normalisation below maps the common spellings onto what the parser
// understands, so hand written and model written code both draw.
const { fitFontSize } = require('./slide-kit');
const { log } = require('./log');

const MAX_CACHE = 64;
const cache = globalThis.__createPptMermaidCache || (globalThis.__createPptMermaidCache = new Map());
let parserPromise = null;

// The diagram declarations the parser recognises.
const DECLARATION_RE = /^\s*(?:flowchart|graph|sequenceDiagram|classDiagram|stateDiagram|stateDiagram-v2|erDiagram|journey|gantt|pie|mindmap|timeline|quadrantChart)\b/i;

function ensureDomShim() {
  if (typeof globalThis.DOMParser === 'function' && typeof globalThis.document === 'object') return;
  const { parseHTML } = require('linkedom');
  const dom = parseHTML('<!doctype html><html><body></body></html>');
  if (typeof globalThis.DOMParser !== 'function') globalThis.DOMParser = dom.DOMParser;
  if (typeof globalThis.document === 'undefined') globalThis.document = dom.document;
}

async function getParser() {
  if (!parserPromise) {
    ensureDomShim();
    parserPromise = import('@excalidraw/mermaid-to-excalidraw').then((m) => m.parseMermaidToExcalidraw);
  }
  return parserPromise;
}

// Maps the spellings the parser does not know onto the ones it does:
//  - a missing diagram declaration ("A-->B") is read as a left to right flow
//  - the thick arrow "-->>" is not in the parser's grammar
//  - the "()]" node shape is not either
function normalizeMermaidCode(code) {
  const text = String(code ?? '').replace(/\r\n/g, '\n').trim().slice(0, 4000);
  if (!text) return '';
  const arrows = text
    .replace(/-->>/g, '-->')
    .replace(/===>/g, '-->')
    .replace(/--->/g, '-->')
    // "A(文本]" is not a valid node shape; the round one is "A(文本)".
    .replace(/\(([^()[\]\n]*)\]/g, '($1)');
  if (DECLARATION_RE.test(arrows)) return arrows;
  return `flowchart LR\n${arrows}`;
}

function cleanMermaidCode(code) {
  return normalizeMermaidCode(code);
}

async function parseMermaid(code) {
  const key = cleanMermaidCode(code);
  if (!key) return null;
  if (cache.has(key)) return cache.get(key);
  const parse = await getParser();
  const res = await parse(key);
  const elements = Array.isArray(res && res.elements) ? res.elements.filter((el) => el && el.type !== 'image') : [];
  if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
  cache.set(key, elements);
  return elements;
}

function getCachedMermaid(code) {
  return cache.get(cleanMermaidCode(code)) || null;
}

async function preloadMermaidDiagrams(content) {
  const outline = Array.isArray(content && content.outline) ? content.outline : [];
  const tasks = [];
  for (const page of outline) {
    const diag = page && page.diagram;
    const code = (diag && diag.kind === 'mermaid' && diag.code) || (page && page.mermaid);
    if (code && !getCachedMermaid(code)) {
      // A diagram the parser cannot read disappears from the preview; the
      // reason has to be written down or the page just looks empty.
      tasks.push(parseMermaid(code).catch((err) => {
        log.warn('Mermaid 图示解析失败，该页将退回普通版式:', err.message || err);
        return null;
      }));
    }
  }
  if (tasks.length) await Promise.all(tasks);
}

const r3 = (v) => Math.round(v * 1000) / 1000;

function elementBounds(el) {
  if (el.type === 'line' || el.type === 'arrow') {
    const pts = Array.isArray(el.points) && el.points.length ? el.points : [[0, 0]];
    const xs = pts.map((p) => (el.x || 0) + p[0]);
    const ys = pts.map((p) => (el.y || 0) + p[1]);
    return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
  }
  const x = el.x || 0;
  const y = el.y || 0;
  return { minX: x, minY: y, maxX: x + (el.width || 0), maxY: y + (el.height || 0) };
}

function arrowHeadPoly(from, to, color, size = 0.12) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const bx = to[0] - ux * size;
  const by = to[1] - uy * size;
  const hw = size * 0.48;
  return {
    t: 'poly',
    pts: [[r3(to[0]), r3(to[1])], [r3(bx - uy * hw), r3(by + ux * hw)], [r3(bx + uy * hw), r3(by - ux * hw)]],
    fill: color,
    line: null
  };
}

function pointAlong(pts, t) {
  if (pts.length === 1) return pts[0];
  const segs = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const d = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    segs.push(d);
    total += d;
  }
  let target = Math.max(0, Math.min(1, t)) * (total || 1);
  for (let i = 0; i < segs.length; i += 1) {
    if (target <= segs[i] || i === segs.length - 1) {
      const ratio = segs[i] > 0 ? target / segs[i] : 0;
      return [
        pts[i][0] + (pts[i + 1][0] - pts[i][0]) * ratio,
        pts[i][1] + (pts[i + 1][1] - pts[i][1]) * ratio
      ];
    }
    target -= segs[i];
  }
  return pts[0];
}

function mermaidElementsToShapes(elements, theme, area) {
  if (!Array.isArray(elements) || elements.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const el of elements) {
    const b = elementBounds(el);
    if (b.minX < minX) minX = b.minX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.maxY > maxY) maxY = b.maxY;
  }
  const bw = Math.max(maxX - minX, 10);
  const bh = Math.max(maxY - minY, 10);
  const scale = Math.min(area.w / bw, area.h / bh);
  const ox = area.x + (area.w - bw * scale) / 2 - minX * scale;
  const oy = area.y + (area.h - bh * scale) / 2 - minY * scale;
  const sx = (px) => r3(ox + px * scale);
  const sy = (py) => r3(oy + py * scale);

  const fillDefault = theme.surfaceAlt || theme.surface || theme.bg;
  const strokeDefault = theme.primary;
  const accent = theme.accentOnLight || theme.accent || theme.primary;
  const ink = theme.ink;
  const bg = theme.bg;

  const shapes = [];
  const labelShapes = [];

  for (const el of elements) {
    const dash = el.strokeStyle === 'dashed' || el.strokeStyle === 'dotted';
    if (el.type === 'rectangle' || el.type === 'ellipse' || el.type === 'diamond') {
      const x = sx(el.x || 0);
      const y = sy(el.y || 0);
      const w = r3((el.width || 40) * scale);
      const h = r3((el.height || 30) * scale);
      const hasCustomBg = el.backgroundColor && el.backgroundColor !== '#ffffff' && el.backgroundColor !== 'transparent';
      const fill = el.backgroundColor === 'transparent' ? null : (hasCustomBg ? el.backgroundColor.replace(/^#/, '') : fillDefault);
      const line = el.strokeColor && el.strokeColor !== '#000000' ? el.strokeColor.replace(/^#/, '') : strokeDefault;
      if (el.type === 'rectangle') {
        shapes.push({ t: 'rect', x, y, w, h, r: el.roundness ? Math.min(0.1, w * 0.12, h * 0.25) : 0, fill, line, lineW: 1.2, dash });
      } else if (el.type === 'ellipse') {
        shapes.push({ t: 'ellipse', x, y, w, h, fill, line, lineW: 1.2, dash });
      } else {
        shapes.push({
          t: 'poly',
          pts: [[r3(x + w / 2), y], [r3(x + w), r3(y + h / 2)], [r3(x + w / 2), r3(y + h)], [x, r3(y + h / 2)]],
          fill, line, lineW: 1.2, dash
        });
      }
      if (el.label && el.label.text) {
        const text = String(el.label.text).trim();
        const pad = el.type === 'diamond' ? Math.min(w, h) * 0.18 : 0.06;
        const tw = Math.max(w - pad * 2, 0.2);
        const th = Math.max(h - pad * 2, 0.18);
        const basePt = Math.max(8, Math.min(13, (el.label.fontSize || 16) * scale * 52));
        const size = fitFontSize(text, { width: tw, height: th, fontSize: basePt, minSize: 7.5, lineSpacing: 1.15 });
        labelShapes.push({ t: 'text', x: r3(x + pad), y: r3(y + pad), w: r3(tw), h: r3(th), text, size, bold: false, color: ink, align: 'center', valign: 'middle' });
      }
    } else if (el.type === 'arrow' || el.type === 'line') {
      const rawPts = Array.isArray(el.points) && el.points.length >= 2 ? el.points : [[0, 0], [20, 0]];
      const pts = rawPts.map((p) => [sx((el.x || 0) + p[0]), sy((el.y || 0) + p[1])]);
      const lineColor = accent;
      if (pts.length === 2) {
        shapes.push({ t: 'line', x1: pts[0][0], y1: pts[0][1], x2: pts[1][0], y2: pts[1][1], line: lineColor, lineW: 1.4, dash });
      } else {
        shapes.push({ t: 'path', d: pts.map((p, i) => [i === 0 ? 'M' : 'L', p[0], p[1]]), fill: null, line: lineColor, lineW: 1.4, dash });
      }
      if (el.type === 'arrow' && el.endArrowhead !== null) {
        shapes.push(arrowHeadPoly(pts[pts.length - 2], pts[pts.length - 1], lineColor));
      }
      if (el.type === 'arrow' && el.startArrowhead && el.startArrowhead !== 'none') {
        shapes.push(arrowHeadPoly(pts[1], pts[0], lineColor));
      }
      if (el.label && el.label.text) {
        const text = String(el.label.text).trim();
        const mid = pointAlong(pts, el.label.labelPosition ?? 0.5);
        const lw = Math.max(0.45, Math.min(1.4, text.length * 0.13 + 0.16));
        const lh = 0.24;
        labelShapes.push({ t: 'rect', x: r3(mid[0] - lw / 2), y: r3(mid[1] - lh / 2), w: r3(lw), h: lh, r: 0.04, fill: bg, line: null });
        labelShapes.push({ t: 'text', x: r3(mid[0] - lw / 2), y: r3(mid[1] - lh / 2), w: r3(lw), h: lh, text, size: 9.5, bold: false, color: theme.muted || ink, align: 'center', valign: 'middle' });
      }
    } else if (el.type === 'text' && el.text) {
      const x = sx(el.x || 0);
      const y = sy(el.y || 0);
      const w = r3(Math.max((el.width || 40) * scale, 0.35));
      const h = r3(Math.max((el.height || 20) * scale, 0.22));
      const basePt = Math.max(8, Math.min(13, (el.fontSize || 16) * scale * 52));
      const size = fitFontSize(el.text, { width: w, height: h, fontSize: basePt, minSize: 7.5, lineSpacing: 1.1 });
      labelShapes.push({ t: 'text', x, y, w, h, text: String(el.text).trim(), size, bold: false, color: ink, align: el.textAlign || 'center', valign: el.verticalAlign || 'middle' });
    }
  }

  return shapes.concat(labelShapes);
}

module.exports = {
  getCachedMermaid,
  preloadMermaidDiagrams,
  mermaidElementsToShapes
};
