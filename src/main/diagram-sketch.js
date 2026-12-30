// Hand-drawn look for diagram shapes powered by roughjs (MIT). Converts each
// neutral shape into roughjs ops in pixel coordinates (1in = 100px) and maps
// the resulting move/line/bezier ops back to inch-based path commands so both
// the SVG live preview and native editable PPTX custGeom shapes share it.
const rough = require('roughjs');

const HAND_FONT = 'KaiTi';
const SCALE = 100;
const gen = rough.generator();

const r3 = (v) => Math.round(v * 1000) / 1000;

function opsToCommands(ops) {
  const cmds = [];
  for (const item of ops) {
    const d = item.data;
    if (item.op === 'move') cmds.push(['M', r3(d[0] / SCALE), r3(d[1] / SCALE)]);
    else if (item.op === 'lineTo') cmds.push(['L', r3(d[0] / SCALE), r3(d[1] / SCALE)]);
    else if (item.op === 'bcurveTo') {
      cmds.push(['C', r3(d[0] / SCALE), r3(d[1] / SCALE), r3(d[2] / SCALE), r3(d[3] / SCALE), r3(d[4] / SCALE), r3(d[5] / SCALE)]);
    }
  }
  return cmds;
}

function roundedRectSvgPath(x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  if (rad <= 0.5) return '';
  return `M ${x + rad} ${y} H ${x + w - rad} A ${rad} ${rad} 0 0 1 ${x + w} ${y + rad} `
    + `V ${y + h - rad} A ${rad} ${rad} 0 0 1 ${x + w - rad} ${y + h} `
    + `H ${x + rad} A ${rad} ${rad} 0 0 1 ${x} ${y + h - rad} `
    + `V ${y + rad} A ${rad} ${rad} 0 0 1 ${x + rad} ${y} Z`;
}

function pathCommandsToSvg(d) {
  return d.map((cmd) => (cmd[0] === 'Z' ? 'Z' : `${cmd[0]} ${cmd.slice(1).map((v) => r3(v * SCALE)).join(' ')}`)).join(' ');
}

function emitDrawable(drawable, shape, out) {
  if (!drawable || !Array.isArray(drawable.sets)) return;
  const alpha = shape.fillAlpha == null ? 1 : shape.fillAlpha;
  for (const set of drawable.sets) {
    const cmds = opsToCommands(set.ops);
    if (!cmds.length) continue;
    if (set.type === 'fillPath' && shape.fill) {
      out.push({ t: 'path', d: cmds, fill: shape.fill, fillAlpha: alpha, line: null });
    } else if (set.type === 'fillSketch' && shape.fill) {
      out.push({ t: 'path', d: cmds, fill: null, line: shape.fill, lineW: 0.75 });
    } else if (set.type === 'path' && shape.line) {
      out.push({ t: 'path', d: cmds, fill: null, line: shape.line, lineW: shape.lineW || 1, dash: shape.dash });
    }
  }
}

function roughOptions(shape, seed, roughness, fillStyle) {
  const alpha = shape.fillAlpha == null ? 1 : shape.fillAlpha;
  const isSolid = alpha >= 0.6;
  const opts = {
    seed,
    roughness: 1.35 * roughness,
    bowing: 1.4 * roughness,
    stroke: shape.line || 'none',
    strokeWidth: (shape.lineW || 1) * 1.35,
    hachureGap: 8,
    hachureAngle: -41
  };
  if (shape.fill) {
    opts.fill = shape.fill;
    opts.fillStyle = isSolid ? 'solid' : fillStyle;
  }
  return opts;
}

// seed: deterministic per page (non-zero, since roughjs treats 0 as random);
// roughness: 0.6 (calm) .. 2 (shaky); fillStyle: 'hachure' | 'cross-hatch' | 'zigzag' | 'dots'
function sketchify(shapes, { seed = 1, roughness = 1, fillStyle = 'hachure' } = {}) {
  const baseSeed = (Math.abs(Number(seed) || 1) >>> 0) || 1;
  const out = [];
  shapes.forEach((shape, idx) => {
    const itemSeed = baseSeed + idx * 17 + 1;
    const opts = roughOptions(shape, itemSeed, roughness, fillStyle);
    switch (shape.t) {
      case 'rect': {
        const x = shape.x * SCALE;
        const y = shape.y * SCALE;
        const w = shape.w * SCALE;
        const h = shape.h * SCALE;
        const r = (shape.r || 0) * SCALE;
        if (w < 14 || h < 14) {
          out.push(shape);
          break;
        }
        const svgPath = roundedRectSvgPath(x, y, w, h, r);
        const drawable = svgPath ? gen.path(svgPath, opts) : gen.rectangle(x, y, w, h, opts);
        emitDrawable(drawable, shape, out);
        break;
      }
      case 'ellipse': {
        const w = shape.w * SCALE;
        const h = shape.h * SCALE;
        if (w < 18 && h < 18) {
          out.push(shape);
          break;
        }
        const drawable = gen.ellipse((shape.x + shape.w / 2) * SCALE, (shape.y + shape.h / 2) * SCALE, w, h, opts);
        emitDrawable(drawable, shape, out);
        break;
      }
      case 'poly': {
        const pts = shape.pts.map(([px, py]) => [px * SCALE, py * SCALE]);
        if (pts.length < 3) break;
        const drawable = gen.polygon(pts, opts);
        emitDrawable(drawable, shape, out);
        break;
      }
      case 'line': {
        const drawable = gen.line(shape.x1 * SCALE, shape.y1 * SCALE, shape.x2 * SCALE, shape.y2 * SCALE, opts);
        emitDrawable(drawable, { ...shape, fill: null }, out);
        break;
      }
      case 'path': {
        const dStr = pathCommandsToSvg(shape.d);
        if (!dStr) break;
        const drawable = gen.path(dStr, opts);
        emitDrawable(drawable, shape, out);
        break;
      }
      case 'text':
        out.push({ ...shape, font: HAND_FONT });
        break;
      default:
        out.push(shape);
    }
  });
  return out;
}

module.exports = { sketchify, HAND_FONT };
