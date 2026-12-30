// Painters for the neutral diagram shape list: native PPTX shapes (editable)
// and an SVG string (live preview / optional raster picture). Both read the
// same list, so what the preview shows is what the file contains.
const { sketchify, HAND_FONT } = require('./diagram-sketch');

const SVG_SCALE = 100; // 1 inch = 100 svg units
const SLIDE_W = 10;
const SLIDE_H = 5.625;

function hex(color) {
  return `#${String(color || '000000').replace(/^#/, '')}`;
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function prepareShapes(result, style) {
  if (!result) return [];
  if (style === 'sketch') return sketchify(result.shapes, { seed: result.seed, roughness: 1 });
  return result.shapes;
}

// ---------- SVG ----------

function pathToSvg(d) {
  return d.map((cmd) => (cmd[0] === 'Z' ? 'Z' : `${cmd[0]}${cmd.slice(1).map((v) => Math.round(v * SVG_SCALE * 10) / 10).join(' ')}`)).join(' ');
}

function svgShape(shape, theme, fonts) {
  const k = SVG_SCALE;
  const fill = shape.fill ? `fill="${hex(shape.fill)}"${shape.fillAlpha != null ? ` fill-opacity="${shape.fillAlpha}"` : ''}` : 'fill="none"';
  const stroke = shape.line
    ? `stroke="${hex(shape.line)}" stroke-width="${(shape.lineW || 1) * 1.333}" stroke-linecap="round" stroke-linejoin="round"${shape.dash ? ' stroke-dasharray="5 5"' : ''}`
    : 'stroke="none"';
  switch (shape.t) {
    case 'rect':
      return `<rect x="${shape.x * k}" y="${shape.y * k}" width="${shape.w * k}" height="${shape.h * k}" rx="${(shape.r || 0) * k}" ${fill} ${stroke}/>`;
    case 'ellipse':
      return `<ellipse cx="${(shape.x + shape.w / 2) * k}" cy="${(shape.y + shape.h / 2) * k}" rx="${(shape.w / 2) * k}" ry="${(shape.h / 2) * k}" ${fill} ${stroke}/>`;
    case 'poly':
      return `<polygon points="${shape.pts.map((q) => `${Math.round(q[0] * k * 10) / 10},${Math.round(q[1] * k * 10) / 10}`).join(' ')}" ${fill} ${stroke}/>`;
    case 'path':
      return `<path d="${pathToSvg(shape.d)}" ${fill} ${stroke}/>`;
    case 'line':
      return `<line x1="${shape.x1 * k}" y1="${shape.y1 * k}" x2="${shape.x2 * k}" y2="${shape.y2 * k}" ${stroke}/>`;
    case 'text': {
      const face = shape.font === 'num' ? (fonts.num || fonts.base) : (shape.font || fonts.base);
      const justify = shape.align === 'center' ? 'center' : (shape.align === 'right' ? 'flex-end' : 'flex-start');
      const items = shape.valign === 'top' ? 'flex-start' : (shape.valign === 'bottom' ? 'flex-end' : 'center');
      const style = `width:100%;height:100%;display:flex;align-items:${items};justify-content:${justify};text-align:${shape.align};`
        + `font-family:'${esc(face)}','Microsoft YaHei',sans-serif;font-size:${Math.round(shape.size / 72 * k * 10) / 10}px;`
        + `font-weight:${shape.bold ? 700 : 400};color:${hex(shape.color)};line-height:1.22;overflow:hidden;overflow-wrap:anywhere;`;
      return `<foreignObject x="${shape.x * k}" y="${shape.y * k}" width="${shape.w * k}" height="${shape.h * k}">`
        + `<div xmlns="http://www.w3.org/1999/xhtml" style="${style}"><span>${esc(shape.text)}</span></div></foreignObject>`;
    }
    default:
      return '';
  }
}

function diagramToSvg(result, theme, { style = 'clean' } = {}) {
  const shapes = prepareShapes(result, style);
  const fonts = { base: style === 'sketch' ? HAND_FONT : (theme.font || 'Microsoft YaHei'), num: theme.numFont || 'Arial' };
  const body = shapes.map((shape) => svgShape(shape, theme, fonts)).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SLIDE_W * SVG_SCALE} ${SLIDE_H * SVG_SCALE}" preserveAspectRatio="none">${body}</svg>`;
}

// ---------- PPTX ----------

function pathPoints(d, ox, oy) {
  const points = [];
  d.forEach((cmd) => {
    if (cmd[0] === 'M') points.push({ x: cmd[1] - ox, y: cmd[2] - oy, moveTo: true });
    else if (cmd[0] === 'L') points.push({ x: cmd[1] - ox, y: cmd[2] - oy });
    else if (cmd[0] === 'C') {
      points.push({ x: cmd[5] - ox, y: cmd[6] - oy, curve: { type: 'cubic', x1: cmd[1] - ox, y1: cmd[2] - oy, x2: cmd[3] - ox, y2: cmd[4] - oy } });
    } else if (cmd[0] === 'Z') points.push({ close: true });
  });
  return points;
}

function pathBounds(d) {
  const xs = [];
  const ys = [];
  d.forEach((cmd) => {
    for (let i = 1; i + 1 < cmd.length; i += 2) {
      xs.push(cmd[i]);
      ys.push(cmd[i + 1]);
    }
  });
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  return { x: minX, y: minY, w: Math.max(Math.max(...xs) - minX, 0.01), h: Math.max(Math.max(...ys) - minY, 0.01) };
}

function lineOptions(shape) {
  if (!shape.line) return undefined;
  const opts = { color: shape.line, width: shape.lineW || 1 };
  if (shape.dash) opts.dashType = 'dash';
  return opts;
}

function fillOptions(shape) {
  if (!shape.fill) return undefined;
  const transparency = shape.fillAlpha != null && shape.fillAlpha < 1 ? Math.round((1 - shape.fillAlpha) * 100) : 0;
  return transparency > 0 ? { color: shape.fill, transparency } : { color: shape.fill };
}

function addCustom(slide, pptx, shape, d) {
  const b = pathBounds(d);
  const props = { x: b.x, y: b.y, w: b.w, h: b.h, points: pathPoints(d, b.x, b.y) };
  const fill = fillOptions(shape);
  if (fill) props.fill = fill;
  const line = lineOptions(shape);
  if (line) props.line = line;
  slide.addShape(pptx.ShapeType.custGeom, props);
}

function drawDiagramPptx(slide, pptx, result, theme, { style = 'clean' } = {}) {
  const shapes = prepareShapes(result, style);
  const baseFont = style === 'sketch' ? HAND_FONT : (theme.font || 'Microsoft YaHei');
  shapes.forEach((shape) => {
    switch (shape.t) {
      case 'rect': {
        const props = { x: shape.x, y: shape.y, w: shape.w, h: shape.h };
        const fill = fillOptions(shape);
        if (fill) props.fill = fill;
        const line = lineOptions(shape);
        if (line) props.line = line;
        if (shape.r > 0) props.rectRadius = shape.r;
        slide.addShape(shape.r > 0 ? pptx.ShapeType.roundRect : pptx.ShapeType.rect, props);
        break;
      }
      case 'ellipse': {
        const props = { x: shape.x, y: shape.y, w: shape.w, h: shape.h };
        const fill = fillOptions(shape);
        if (fill) props.fill = fill;
        const line = lineOptions(shape);
        if (line) props.line = line;
        slide.addShape(pptx.ShapeType.ellipse, props);
        break;
      }
      case 'poly': {
        const d = shape.pts.map((q, i) => [i === 0 ? 'M' : 'L', q[0], q[1]]).concat([['Z']]);
        addCustom(slide, pptx, shape, d);
        break;
      }
      case 'path':
        addCustom(slide, pptx, shape, shape.d);
        break;
      case 'line':
        addCustom(slide, pptx, shape, [['M', shape.x1, shape.y1], ['L', shape.x2, shape.y2]]);
        break;
      case 'text':
        slide.addText(shape.text, {
          x: shape.x, y: shape.y, w: shape.w, h: shape.h,
          fontFace: shape.font === 'num' ? (theme.numFont || 'Arial') : (shape.font || baseFont),
          fontSize: shape.size, bold: Boolean(shape.bold), color: shape.color,
          align: shape.align, valign: shape.valign, margin: 0, fit: 'shrink', lineSpacingMultiple: 1.1
        });
        break;
      default:
    }
  });
}

module.exports = { diagramToSvg, drawDiagramPptx, prepareShapes };
