// Reusable 3D isometric, faceted, and organic SVG shape primitives for the
// local editorial illustration engine. Keeping geometry helpers here lets
// visual-art.js compose rich, varied scenes without repeating projection math.
const WHITE = '#FFFFFF';

function r2(value) {
  return Math.round(value * 100) / 100;
}

function between(rnd, min, max) {
  return min + rnd() * (max - min);
}

function hex(color) {
  return `#${String(color).replace(/^#/, '').toUpperCase()}`;
}

function pickVariant(rnd, count) {
  if (count <= 1) return 0;
  return Math.floor(rnd() * count) % count;
}

// Isometric projection helper: maps 3D (x, y, z) where z is up to 2D canvas.
function isoProject(ox, oy, x, y, z = 0) {
  return {
    x: r2(ox + (x - y) * 0.866),
    y: r2(oy + (x + y) * 0.5 - z)
  };
}

// True 3D isometric prism with 3-point lighting and specular edge highlights.
function isoBox(ox, oy, x, y, z, dx, dy, dz, colors) {
  const p001 = isoProject(ox, oy, x, y, z + dz);
  const p101 = isoProject(ox, oy, x + dx, y, z + dz);
  const p111 = isoProject(ox, oy, x + dx, y + dy, z + dz);
  const p011 = isoProject(ox, oy, x, y + dy, z + dz);
  const p100 = isoProject(ox, oy, x + dx, y, z);
  const p110 = isoProject(ox, oy, x + dx, y + dy, z);
  const p010 = isoProject(ox, oy, x, y + dy, z);
  const top = `${p001.x},${p001.y} ${p101.x},${p101.y} ${p111.x},${p111.y} ${p011.x},${p011.y}`;
  const left = `${p011.x},${p011.y} ${p111.x},${p111.y} ${p110.x},${p110.y} ${p010.x},${p010.y}`;
  const right = `${p111.x},${p111.y} ${p101.x},${p101.y} ${p100.x},${p100.y} ${p110.x},${p110.y}`;
  return `<g>
    <polygon points="${left}" fill="${colors.left}" opacity="${colors.opacity ?? 0.96}"/>
    <polygon points="${right}" fill="${colors.right}" opacity="${colors.opacity ?? 0.96}"/>
    <polygon points="${top}" fill="${colors.top}" opacity="${colors.opacity ?? 0.99}"/>
    <polyline points="${p011.x},${p011.y} ${p111.x},${p111.y} ${p101.x},${p101.y}" fill="none" stroke="${WHITE}" stroke-opacity="0.58" stroke-width="2" stroke-linejoin="round"/>
    <line x1="${p111.x}" y1="${p111.y}" x2="${p110.x}" y2="${p110.y}" stroke="${WHITE}" stroke-opacity="0.32" stroke-width="1.6"/>
  </g>`;
}

// 3D isometric cylinder/disc with curved side wall, top ellipse, and rim highlight.
function isoCylinder(ox, oy, cx, cy, z, rx, ry, h, colors) {
  const topCenter = isoProject(ox, oy, cx, cy, z + h);
  const botCenter = isoProject(ox, oy, cx, cy, z);
  const opacity = colors.opacity ?? 0.96;
  const xL = r2(topCenter.x - rx);
  const xR = r2(topCenter.x + rx);
  const topY = r2(topCenter.y);
  const botY = r2(botCenter.y);
  const bodyD = `M ${xL} ${topY} L ${xL} ${botY} A ${r2(rx)} ${r2(ry)} 0 0 0 ${xR} ${botY} L ${xR} ${topY} A ${r2(rx)} ${r2(ry)} 0 0 1 ${xL} ${topY} Z`;
  const shadeD = `M ${r2(topCenter.x)} ${r2(topY + ry)} L ${r2(botCenter.x)} ${r2(botY + ry)} A ${r2(rx)} ${r2(ry)} 0 0 0 ${xR} ${botY} L ${xR} ${topY} A ${r2(rx)} ${r2(ry)} 0 0 1 ${r2(topCenter.x)} ${r2(topY + ry)} Z`;
  return `<g>
    <path d="${bodyD}" fill="${colors.left}" opacity="${opacity}"/>
    <path d="${shadeD}" fill="${colors.right}" opacity="${r2(opacity * 0.9)}"/>
    <ellipse cx="${topCenter.x}" cy="${topY}" rx="${r2(rx)}" ry="${r2(ry)}" fill="${colors.top}" opacity="${opacity}"/>
    <ellipse cx="${topCenter.x}" cy="${topY}" rx="${r2(rx)}" ry="${r2(ry)}" fill="none" stroke="${WHITE}" stroke-opacity="0.52" stroke-width="2"/>
  </g>`;
}

// 3D isometric hexagonal prism with three visible side facets and hexagonal cap.
function isoHexPrism(ox, oy, cx, cy, z, radius, h, colors) {
  const angles = [0, 60, 120, 180, 240, 300].map((deg) => (deg * Math.PI) / 180);
  const topPts = angles.map((a) => isoProject(ox, oy, cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, z + h));
  const botPts = angles.map((a) => isoProject(ox, oy, cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, z));
  const opacity = colors.opacity ?? 0.96;
  const topPoly = topPts.map((pt) => `${pt.x},${pt.y}`).join(' ');
  const visibleFaces = [
    { idx: [0, 1], fill: colors.right },
    { idx: [1, 2], fill: colors.left },
    { idx: [2, 3], fill: colors.litSide || colors.left }
  ].map(({ idx, fill }) => {
    const [a, b] = idx;
    const pts = `${topPts[a].x},${topPts[a].y} ${topPts[b].x},${topPts[b].y} ${botPts[b].x},${botPts[b].y} ${botPts[a].x},${botPts[a].y}`;
    return `<polygon points="${pts}" fill="${fill}" opacity="${opacity}"/>`;
  }).join('');
  return `<g>
    ${visibleFaces}
    <polygon points="${topPoly}" fill="${colors.top}" opacity="${colors.topOpacity ?? 0.99}"/>
    <polygon points="${topPoly}" fill="none" stroke="${WHITE}" stroke-opacity="0.52" stroke-width="1.8" stroke-linejoin="round"/>
  </g>`;
}

// 3D faceted pyramid / crystal spire projecting from an n-sided base to an apex.
function isoPyramid(ox, oy, cx, cy, z, baseR, h, sides, colors) {
  const n = Math.max(3, sides || 4);
  const apex = isoProject(ox, oy, cx, cy, z + h);
  const basePts = [];
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2 + Math.PI / n;
    basePts.push(isoProject(ox, oy, cx + Math.cos(a) * baseR, cy + Math.sin(a) * baseR, z));
  }
  const faces = [];
  for (let i = 0; i < n; i += 1) {
    const p1 = basePts[i];
    const p2 = basePts[(i + 1) % n];
    const midY = (p1.y + p2.y) / 2;
    const center = isoProject(ox, oy, cx, cy, z);
    if (midY >= center.y - baseR * 0.25) {
      const isLeft = (p1.x + p2.x) / 2 < apex.x;
      const fill = isLeft ? colors.top : colors.right;
      faces.push(`<polygon points="${apex.x},${apex.y} ${p1.x},${p1.y} ${p2.x},${p2.y}" fill="${fill}" opacity="${colors.opacity ?? 0.94}"/>`);
    }
  }
  return `<g>
    ${faces.join('')}
    <line x1="${apex.x}" y1="${apex.y}" x2="${basePts[0].x}" y2="${basePts[0].y}" stroke="${WHITE}" stroke-opacity="0.45" stroke-width="1.8"/>
  </g>`;
}

// 2.5D multi-faceted gem / polyhedron with inner table facet and specular edges.
function facetedGem(cx, cy, rx, ry, sides, rotDeg, colors) {
  const n = Math.max(5, sides || 6);
  const rot = (rotDeg * Math.PI) / 180;
  const outer = [];
  const inner = [];
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2 + rot;
    outer.push({ x: r2(cx + Math.cos(a) * rx), y: r2(cy + Math.sin(a) * ry) });
    inner.push({ x: r2(cx + Math.cos(a) * rx * 0.48), y: r2(cy + Math.sin(a) * ry * 0.48) });
  }
  const facets = [];
  for (let i = 0; i < n; i += 1) {
    const next = (i + 1) % n;
    const lit = i < Math.ceil(n / 2);
    const fill = lit ? (i % 2 === 0 ? colors.lit : colors.mid) : (i % 2 === 0 ? colors.shade : colors.deep);
    facets.push(`<polygon points="${outer[i].x},${outer[i].y} ${outer[next].x},${outer[next].y} ${inner[next].x},${inner[next].y} ${inner[i].x},${inner[i].y}" fill="${fill}" opacity="0.94" stroke="${WHITE}" stroke-opacity="0.28" stroke-width="1.4"/>`);
  }
  const tablePts = inner.map((pt) => `${pt.x},${pt.y}`).join(' ');
  facets.push(`<polygon points="${tablePts}" fill="${colors.top}" opacity="0.96" stroke="${WHITE}" stroke-opacity="0.58" stroke-width="1.8"/>`);
  return `<g>${facets.join('')}</g>`;
}

// Extruded 3D mechanical gear with outer teeth, recessed hub, and center bore.
function gearPath(cx, cy, outerR, innerR, teeth, rotDeg = 0) {
  const step = (Math.PI * 2) / teeth;
  const rot = (rotDeg * Math.PI) / 180;
  const pts = [];
  for (let i = 0; i < teeth; i += 1) {
    const a0 = i * step + rot;
    const a1 = a0 + step * 0.22;
    const a2 = a0 + step * 0.48;
    const a3 = a0 + step * 0.72;
    pts.push(`${r2(cx + Math.cos(a0) * innerR)},${r2(cy + Math.sin(a0) * innerR)}`);
    pts.push(`${r2(cx + Math.cos(a1) * outerR)},${r2(cy + Math.sin(a1) * outerR)}`);
    pts.push(`${r2(cx + Math.cos(a2) * outerR)},${r2(cy + Math.sin(a2) * outerR)}`);
    pts.push(`${r2(cx + Math.cos(a3) * innerR)},${r2(cy + Math.sin(a3) * innerR)}`);
  }
  return `M ${pts[0]} L ${pts.slice(1).join(' L ')} Z`;
}

function gear3D(cx, cy, outerR, innerR, holeR, teeth, rotDeg, depth, colors) {
  const backD = gearPath(cx, cy + depth, outerR, innerR, teeth, rotDeg);
  const frontD = gearPath(cx, cy, outerR, innerR, teeth, rotDeg);
  return `<g>
    <path d="${backD}" fill="${colors.shade}" opacity="0.95"/>
    <path d="${frontD}" fill="${colors.face}" stroke="${WHITE}" stroke-opacity="0.46" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="${r2(cx)}" cy="${r2(cy)}" r="${r2(innerR * 0.68)}" fill="none" stroke="${WHITE}" stroke-opacity="0.28" stroke-width="2"/>
    <circle cx="${r2(cx)}" cy="${r2(cy)}" r="${r2(holeR)}" fill="${colors.bore}" stroke="${WHITE}" stroke-opacity="0.45" stroke-width="2"/>
  </g>`;
}

// Smooth closed organic blob using Catmull-Rom-like cubic bezier handles.
function organicBlob(cx, cy, r, lobes, rnd, fill, opacity = 0.35) {
  const n = Math.max(6, lobes || 8);
  const pts = [];
  const phase = between(rnd, 0, Math.PI * 2);
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2 + phase;
    const rad = r * between(rnd, 0.78, 1.22);
    pts.push({ x: cx + Math.cos(a) * rad, y: cy + Math.sin(a) * rad });
  }
  let d = '';
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const cp1x = r2(p1.x + (p2.x - p0.x) / 6);
    const cp1y = r2(p1.y + (p2.y - p0.y) / 6);
    const cp2x = r2(p2.x - (p3.x - p1.x) / 6);
    const cp2y = r2(p2.y - (p3.y - p1.y) / 6);
    if (i === 0) d += `M ${r2(p1.x)} ${r2(p1.y)} `;
    d += `C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${r2(p2.x)} ${r2(p2.y)} `;
  }
  return `<path d="${d}Z" fill="${fill}" opacity="${opacity}"/>`;
}

// Floating micro-shapes & constellation accents that give each render unique texture.
function specialAccents(p, rnd, styleId = 'studio3d') {
  const parts = [];
  const isLight = p.isLightBg;
  const ink = isLight ? hex(p.primary) : WHITE;
  const mode = pickVariant(rnd, 3);

  // Floating geometric shards (diamonds, triangles, hexagons) in outer margins
  const shardCount = 5;
  for (let i = 0; i < shardCount; i += 1) {
    const sx = i % 2 === 0 ? between(rnd, 90, 220) : between(rnd, 780, 910);
    const sy = between(rnd, 130, 960);
    const sz = between(rnd, 8, 16);
    const rot = Math.round(between(rnd, 0, 360));
    const fill = i % 2 === 0 ? hex(p.hot) : hex(p.soft);
    const op = r2(between(rnd, 0.25, 0.55));
    if (i % 3 === 0) {
      parts.push(`<polygon points="${r2(sx)},${r2(sy - sz)} ${r2(sx + sz * 0.7)},${r2(sy)} ${r2(sx)},${r2(sy + sz)} ${r2(sx - sz * 0.7)},${r2(sy)}" fill="${fill}" opacity="${op}" transform="rotate(${rot} ${r2(sx)} ${r2(sy)})"/>`);
    } else if (i % 3 === 1) {
      parts.push(`<polygon points="${r2(sx)},${r2(sy - sz)} ${r2(sx + sz * 0.86)},${r2(sy + sz * 0.6)} ${r2(sx - sz * 0.86)},${r2(sy + sz * 0.6)}" fill="none" stroke="${fill}" stroke-opacity="${op}" stroke-width="2" transform="rotate(${rot} ${r2(sx)} ${r2(sy)})"/>`);
    } else {
      parts.push(`<circle cx="${r2(sx)}" cy="${r2(sy)}" r="${r2(sz * 0.55)}" fill="none" stroke="${ink}" stroke-opacity="${r2(op * 0.7)}" stroke-width="1.8"/>`);
    }
  }

  // Subtle constellation or orbital arc depending on mode
  if (mode === 0) {
    const pts = Array.from({ length: 4 }, (_, idx) => ({
      x: r2(between(rnd, 110 + idx * 180, 260 + idx * 180)),
      y: r2(between(rnd, 100, 240))
    }));
    const poly = pts.map((pt) => `${pt.x},${pt.y}`).join(' ');
    parts.push(`<polyline points="${poly}" fill="none" stroke="${ink}" stroke-opacity="0.18" stroke-width="1.4" stroke-dasharray="4 6"/>`);
    pts.forEach((pt) => parts.push(`<circle cx="${pt.x}" cy="${pt.y}" r="3.2" fill="${hex(p.hot)}" opacity="0.55"/>`));
  } else if (mode === 1 && styleId !== 'minimal3d') {
    const arcR = r2(between(rnd, 380, 440));
    parts.push(`<circle cx="500" cy="580" r="${arcR}" fill="none" stroke="${ink}" stroke-opacity="0.12" stroke-width="1.5" stroke-dasharray="3 18"/>`);
  }

  return `<g>${parts.join('')}</g>`;
}

module.exports = {
  r2,
  between,
  hex,
  pickVariant,
  isoProject,
  isoBox,
  isoCylinder,
  isoHexPrism,
  isoPyramid,
  facetedGem,
  gear3D,
  organicBlob,
  specialAccents
};
