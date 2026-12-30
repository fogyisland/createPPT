// The painters of the illustration engine: the background, the frame and the
// twelve motif drawers. Every drawer receives a palette and a seeded random
// source and returns SVG markup.

const {
  r2,
  between,
  hex,
  isoProject,
  isoBox
} = require('./visual-shapes');
const {
  drawNetworkHex,
  drawNetworkHelix,
  drawGrowthSpiral,
  drawGrowthRocket,
  drawOrbitGyro,
  drawLayersDiscs,
  drawLayersPyramid,
  drawWaveFluid,
  drawGridTowers,
  drawCompassRadar,
  drawFlowGears,
  drawSparkPrism,
  drawHorizonPortal,
  drawHorizonSkyline,
  drawShield,
  drawPuzzle,
  drawHourglass,
  drawBrain
} = require('./visual-motifs-extra');
const { escXml, WHITE, DEEPEST, CANVAS_W, CANVAS_H } = require('./visual-tokens');

function svgDefs(p) {
  return `<defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${hex(p.deepB)}"/>
      <stop offset="0.52" stop-color="${hex(p.deepA)}"/>
      <stop offset="1" stop-color="${hex(p.deepC)}"/>
    </linearGradient>
    <radialGradient id="halo" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="${hex(p.glow)}" stop-opacity="0.76"/>
      <stop offset="0.48" stop-color="${hex(p.primary)}" stop-opacity="0.32"/>
      <stop offset="1" stop-color="${hex(p.deepB)}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="orb" cx="0.32" cy="0.28" r="0.72">
      <stop offset="0" stop-color="${WHITE}" stop-opacity="0.98"/>
      <stop offset="0.24" stop-color="${hex(p.soft)}"/>
      <stop offset="0.68" stop-color="${hex(p.primary)}"/>
      <stop offset="1" stop-color="${hex(p.shade)}"/>
    </radialGradient>
    <radialGradient id="hotOrb" cx="0.32" cy="0.28" r="0.72">
      <stop offset="0" stop-color="${WHITE}" stop-opacity="0.96"/>
      <stop offset="0.3" stop-color="${hex(p.hotLit)}"/>
      <stop offset="0.74" stop-color="${hex(p.hot)}"/>
      <stop offset="1" stop-color="${hex(p.hotShade)}"/>
    </radialGradient>
    <linearGradient id="main" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${hex(p.lit)}"/>
      <stop offset="0.5" stop-color="${hex(p.primary)}"/>
      <stop offset="1" stop-color="${hex(p.shade)}"/>
    </linearGradient>
    <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${WHITE}" stop-opacity="0.3"/>
      <stop offset="0.5" stop-color="${WHITE}" stop-opacity="0.1"/>
      <stop offset="1" stop-color="${WHITE}" stop-opacity="0.03"/>
    </linearGradient>
    <linearGradient id="oneSkillRim" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${WHITE}" stop-opacity="0.58"/>
      <stop offset="0.5" stop-color="${hex(p.hot)}" stop-opacity="0.34"/>
      <stop offset="1" stop-color="${WHITE}" stop-opacity="0.08"/>
    </linearGradient>
    <linearGradient id="metal" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${WHITE}" stop-opacity="0.58"/>
      <stop offset="0.45" stop-color="${hex(p.soft)}" stop-opacity="0.34"/>
      <stop offset="1" stop-color="${hex(p.shade)}" stop-opacity="0.8"/>
    </linearGradient>
    <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${DEEPEST}" stop-opacity="0"/>
      <stop offset="1" stop-color="${DEEPEST}" stop-opacity="0.5"/>
    </linearGradient>
    <radialGradient id="floorShadow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="${DEEPEST}" stop-opacity="0.65"/>
      <stop offset="0.6" stop-color="${DEEPEST}" stop-opacity="0.25"/>
      <stop offset="1" stop-color="${DEEPEST}" stop-opacity="0"/>
    </radialGradient>
    <pattern id="dotGrid" width="36" height="36" patternUnits="userSpaceOnUse">
      <circle cx="18" cy="18" r="1.2" fill="${WHITE}" fill-opacity="0.1"/>
    </pattern>
    <filter id="blur" filterUnits="userSpaceOnUse" x="-100" y="-100" width="1200" height="1400">
      <feGaussianBlur stdDeviation="34"/>
    </filter>
    <filter id="softGlow" filterUnits="userSpaceOnUse" x="-100" y="-100" width="1200" height="1400">
      <feGaussianBlur stdDeviation="11" result="blur"/>
      <feMerge>
        <feMergeNode in="blur"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>
    <filter id="shadow" filterUnits="userSpaceOnUse" x="-100" y="-100" width="1200" height="1400">
      <feDropShadow dx="0" dy="18" stdDeviation="16" flood-color="${DEEPEST}" flood-opacity="0.46"/>
    </filter>
  </defs>`;
}

function backgroundLayer(p, rnd, styleId = 'studio3d') {
  const haloX = between(rnd, 280, 720);
  const haloY = between(rnd, 260, 520);
  const haloR = between(rnd, 380, 500);
  const blurX = between(rnd, 180, 820);
  const blurY = between(rnd, 740, 1020);
  if (['editorial', 'clay', 'minimal3d', 'pastel_paper', 'nordic_mist', 'warm_sand'].includes(styleId)) {
    const gridStroke = hex(p.primary);
    return `<rect width="${CANVAS_W}" height="${CANVAS_H}" fill="url(#bg)"/>
      <circle cx="${r2(haloX)}" cy="${r2(haloY)}" r="${r2(haloR)}" fill="url(#halo)" opacity="${styleId === 'minimal3d' || styleId === 'nordic_mist' ? 0.14 : 0.28}"/>
      <circle cx="${r2(blurX)}" cy="${r2(blurY)}" r="${r2(between(rnd, 240, 340))}" fill="${hex(p.glow)}" opacity="${styleId === 'minimal3d' ? 0.08 : 0.16}" filter="url(#blur)"/>
      ${styleId === 'editorial' || styleId === 'nordic_mist' ? `<g stroke="${gridStroke}" stroke-opacity="0.07" stroke-width="1.5"><line x1="120" y1="0" x2="120" y2="1200"/><line x1="880" y1="0" x2="880" y2="1200"/><line x1="0" y1="220" x2="1000" y2="220"/><line x1="0" y1="980" x2="1000" y2="980"/></g>` : ''}
      <ellipse cx="500" cy="990" rx="340" ry="56" fill="url(#floorShadow)" opacity="${styleId === 'minimal3d' ? 0.18 : 0.24}"/>`;
  }
  if (styleId === 'blueprint') {
    return `<rect width="${CANVAS_W}" height="${CANVAS_H}" fill="url(#bg)"/>
      <g stroke="${WHITE}" stroke-opacity="0.08" stroke-width="1">
        ${Array.from({ length: 11 }, (_, idx) => `<line x1="${idx * 100}" y1="0" x2="${idx * 100}" y2="1200"/>`).join('')}
        ${Array.from({ length: 13 }, (_, idx) => `<line x1="0" y1="${idx * 100}" x2="1000" y2="${idx * 100}"/>`).join('')}
      </g>
      <circle cx="500" cy="590" r="390" fill="none" stroke="${WHITE}" stroke-opacity="0.16" stroke-width="1.5" stroke-dasharray="8 8"/>
      <ellipse cx="500" cy="990" rx="340" ry="56" fill="url(#floorShadow)" opacity="0.5"/>`;
  }
  if (styleId === 'one_skill') {
    return `<rect width="${CANVAS_W}" height="${CANVAS_H}" fill="url(#bg)"/>
      <circle cx="${r2(haloX)}" cy="${r2(haloY)}" r="${r2(haloR * 1.1)}" fill="#7928CA" opacity="0.34" filter="url(#blur)"/>
      <circle cx="${r2(blurX)}" cy="${r2(blurY)}" r="${r2(between(rnd, 260, 360))}" fill="#00DFD8" opacity="0.24" filter="url(#blur)"/>
      <g stroke="${WHITE}" stroke-opacity="0.05" stroke-width="1">
        ${Array.from({ length: 7 }, (_, i) => `<line x1="${125 * (i + 1)}" y1="60" x2="${125 * (i + 1)}" y2="1140"/>`).join('')}
      </g>
      <rect x="60" y="60" width="880" height="1080" rx="38" fill="url(#glass)" fill-opacity="0.52" stroke="url(#oneSkillRim)" stroke-width="2.2" filter="url(#shadow)"/>
      <ellipse cx="500" cy="990" rx="340" ry="56" fill="url(#floorShadow)" opacity="0.56"/>`;
  }
  if (styleId === 'frosted' || styleId === 'corporate_glass' || styleId === 'gradient_mesh') {
    return `<rect width="${CANVAS_W}" height="${CANVAS_H}" fill="url(#bg)"/>
      <circle cx="${r2(haloX)}" cy="${r2(haloY)}" r="${r2(haloR * 1.15)}" fill="${hex(p.glow)}" opacity="0.34" filter="url(#blur)"/>
      <circle cx="${r2(blurX)}" cy="${r2(blurY)}" r="${r2(between(rnd, 280, 380))}" fill="${hex(p.soft)}" opacity="0.26" filter="url(#blur)"/>
      <rect x="64" y="64" width="872" height="1072" rx="44" fill="url(#glass)" stroke="${WHITE}" stroke-opacity="0.28" stroke-width="2"/>
      <ellipse cx="500" cy="990" rx="340" ry="60" fill="url(#floorShadow)" opacity="0.52"/>`;
  }
  const gridOpacity = styleId === 'neon' || styleId === 'cybergrid' ? 0.24 : 1;
  return `<rect width="${CANVAS_W}" height="${CANVAS_H}" fill="url(#bg)"/>
    <rect width="${CANVAS_W}" height="${CANVAS_H}" fill="url(#dotGrid)" opacity="${gridOpacity}"/>
    ${styleId === 'neon' || styleId === 'cybergrid' ? `<g stroke="${hex(p.glow)}" stroke-opacity="0.16" stroke-width="1"><line x1="0" y1="960" x2="1000" y2="960"/><line x1="500" y1="780" x2="100" y2="1200"/><line x1="500" y1="780" x2="900" y2="1200"/><line x1="500" y1="780" x2="320" y2="1200"/><line x1="500" y1="780" x2="680" y2="1200"/></g>` : ''}
    <circle cx="${r2(haloX)}" cy="${r2(haloY)}" r="${r2(haloR)}" fill="url(#halo)" opacity="${styleId === 'neon' || styleId === 'cybergrid' ? 0.92 : 0.82}"/>
    <circle cx="${r2(blurX)}" cy="${r2(blurY)}" r="${r2(between(rnd, 240, 340))}" fill="${hex(p.glow)}" opacity="0.18" filter="url(#blur)"/>
    <ellipse cx="500" cy="990" rx="350" ry="64" fill="url(#floorShadow)" opacity="0.72"/>
    <rect y="820" width="${CANVAS_W}" height="380" fill="url(#fade)"/>`;
}

function frameLayer(p, styleId = 'studio3d', tokens = null) {
  const stroke = hex(p.frameInk || WHITE);
  const opacity = styleId === 'editorial' ? 0.28 : 0.24;
  const pillFill = p.isLightBg ? WHITE : DEEPEST;
  const pillText = p.isLightBg ? hex(p.frameInk || '1A2230') : WHITE;
  const caption = tokens && (tokens.headline || tokens.kicker);
  const badge = caption
    ? `<g>
        <rect x="64" y="1064" width="${Math.min(872, Math.max(220, caption.length * 24 + 72))}" height="52" rx="26" fill="${pillFill}" fill-opacity="${p.isLightBg ? 0.86 : 0.56}" stroke="${stroke}" stroke-opacity="0.22" stroke-width="1.5"/>
        <circle cx="96" cy="1090" r="6" fill="${hex(p.hot)}"/>
        <text x="116" y="1097" font-family="sans-serif" font-size="22" font-weight="600" fill="${pillText}" opacity="0.92">${escXml(caption)}</text>
      </g>`
    : `<circle cx="90" cy="1110" r="4.5" fill="${hex(p.hot)}" opacity="0.85"/>
       <line x1="108" y1="1110" x2="180" y2="1110" stroke="${stroke}" stroke-opacity="${opacity}" stroke-width="2" stroke-linecap="round"/>`;
  if (styleId === 'frosted' || styleId === 'clay' || styleId === 'one_skill') return badge;
  return `<g fill="none" stroke="${stroke}" stroke-opacity="${opacity}" stroke-width="2" stroke-linecap="round">
      <path d="M56 88 V56 H88"/>
      <path d="M912 56 H944 V88"/>
      <path d="M56 1112 V1144 H88"/>
      <path d="M912 1144 H944 V1112"/>
    </g>
    ${badge}`;
}

function accentDots(p, rnd) {
  const dots = [];
  for (let i = 0; i < 9; i += 1) {
    dots.push(`<circle cx="${r2(between(rnd, 90, 910))}" cy="${r2(between(rnd, 90, 1110))}" r="${r2(between(rnd, 2, 5))}" fill="${hex(p.soft)}" opacity="${r2(between(rnd, 0.22, 0.6))}"/>`);
  }
  return dots.join('');
}


function drawNetwork(p, rnd) {
  const cx = 500;
  const cy = 580;
  const hubR = 76;
  const rings = [
    { rx: 225, ry: 122, tilt: -14, count: 5 },
    { rx: 365, ry: 198, tilt: 12, count: 7 }
  ];
  const nodes = [];
  rings.forEach((ring, ringIdx) => {
    const radTilt = (ring.tilt * Math.PI) / 180;
    for (let i = 0; i < ring.count; i += 1) {
      const theta = (i / ring.count) * Math.PI * 2 + between(rnd, -0.18, 0.18) + ringIdx * 0.4;
      const lx = Math.cos(theta) * ring.rx;
      const ly = Math.sin(theta) * ring.ry;
      const x = cx + lx * Math.cos(radTilt) - ly * Math.sin(radTilt);
      const y = cy + lx * Math.sin(radTilt) + ly * Math.cos(radTilt);
      const depth = Math.sin(theta);
      nodes.push({
        x,
        y,
        depth,
        r: (ringIdx === 0 ? 22 : 16) * (0.85 + (depth + 1) * 0.16),
        hot: (i + ringIdx) % 3 === 0
      });
    }
  });
  const backNodes = nodes.filter((n) => n.depth < 0).sort((a, b) => a.depth - b.depth);
  const frontNodes = nodes.filter((n) => n.depth >= 0).sort((a, b) => a.depth - b.depth);
  const drawTubes = (list, fromSurface) => list.map((node) => {
    const dx = node.x - cx;
    const dy = node.y - cy;
    const dist = Math.hypot(dx, dy) || 1;
    const sx = fromSurface ? cx + (dx / dist) * (hubR * 0.92) : cx;
    const sy = fromSurface ? cy + (dy / dist) * (hubR * 0.92) : cy;
    const ctrlX = (sx + node.x) / 2;
    const ctrlY = (sy + node.y) / 2 - 40;
    return `<path d="M${r2(sx)} ${r2(sy)} Q${r2(ctrlX)} ${r2(ctrlY)} ${r2(node.x)} ${r2(node.y)}" fill="none" stroke="${node.hot ? hex(p.hot) : hex(p.glow)}" stroke-opacity="${fromSurface ? 0.68 : 0.28}" stroke-width="${fromSurface ? 3 : 1.8}"/>`;
  }).join('');
  const drawSpheres = (list) => list.map((node) => `<g filter="url(#shadow)">
    <circle cx="${r2(node.x)}" cy="${r2(node.y)}" r="${r2(node.r * 1.55)}" fill="${node.hot ? hex(p.hot) : hex(p.glow)}" opacity="0.16"/>
    <circle cx="${r2(node.x)}" cy="${r2(node.y)}" r="${r2(node.r)}" fill="${node.hot ? 'url(#hotOrb)' : 'url(#orb)'}"/>
  </g>`).join('');
  return `<ellipse cx="${cx}" cy="${cy}" rx="225" ry="122" fill="none" stroke="${WHITE}" stroke-opacity="0.16" stroke-width="2" transform="rotate(-14 ${cx} ${cy})"/>
    <ellipse cx="${cx}" cy="${cy}" rx="365" ry="198" fill="none" stroke="${hex(p.glow)}" stroke-opacity="0.22" stroke-width="2" stroke-dasharray="6 12" transform="rotate(12 ${cx} ${cy})"/>
    ${drawTubes(backNodes, false)}
    ${drawSpheres(backNodes)}
    <circle cx="${cx}" cy="${cy}" r="106" fill="${hex(p.glow)}" opacity="0.22" filter="url(#softGlow)"/>
    <circle cx="${cx}" cy="${cy}" r="${hubR}" fill="url(#orb)" filter="url(#shadow)"/>
    <ellipse cx="${cx}" cy="${cy}" rx="102" ry="36" fill="none" stroke="${WHITE}" stroke-opacity="0.42" stroke-width="2.5" transform="rotate(-18 ${cx} ${cy})"/>
    ${drawTubes(frontNodes, true)}
    ${drawSpheres(frontNodes)}`;
}

// 3D isometric extruded growth pillars + floating 3D trend ribbon.
function drawGrowth(p, rnd) {
  const ox = 250;
  const oy = 790;
  const heights = [150, 240, 340, 460, 595];
  const basePlate = isoBox(ox, oy + 26, -35, -35, -24, 520, 150, 24, {
    top: 'url(#glass)',
    left: hex(p.deepA),
    right: hex(p.shade),
    opacity: 0.78
  });
  const pillars = [];
  const tops = [];
  for (let i = 0; i < heights.length; i += 1) {
    const h = heights[i] * between(rnd, 0.94, 1.04);
    const x = i * 98;
    const isPeak = i === heights.length - 1;
    const colors = isPeak
      ? { top: hex(p.hotLit), left: hex(p.hot), right: hex(p.hotShade) }
      : { top: hex(p.soft), left: hex(p.primary), right: hex(p.shade) };
    pillars.push(isoBox(ox, oy, x, 10, 0, 62, 62, h, colors));
    tops.push(isoProject(ox, oy, x + 31, 41, h + 46));
  }
  let curveD = `M ${tops[0].x} ${tops[0].y}`;
  for (let i = 1; i < tops.length; i += 1) {
    const prev = tops[i - 1];
    const curr = tops[i];
    const midX = r2((prev.x + curr.x) / 2);
    curveD += ` C ${midX} ${prev.y}, ${midX} ${curr.y}, ${curr.x} ${curr.y}`;
  }
  const peak = tops[tops.length - 1];
  const nodes = tops.map((pt, idx) => `<circle cx="${pt.x}" cy="${pt.y}" r="${idx === tops.length - 1 ? 15 : 8.5}" fill="url(#hotOrb)" filter="url(#shadow)"/>`).join('');
  return `${basePlate}
    <g filter="url(#shadow)">${pillars.join('')}</g>
    <path d="${curveD}" fill="none" stroke="${hex(p.hot)}" stroke-width="6.5" stroke-linecap="round" filter="url(#softGlow)"/>
    <path d="${curveD}" fill="none" stroke="${WHITE}" stroke-opacity="0.72" stroke-width="2" stroke-linecap="round"/>
    ${nodes}
    <circle cx="${peak.x}" cy="${peak.y}" r="34" fill="none" stroke="${hex(p.hot)}" stroke-opacity="0.52" stroke-width="2.5"/>`;
}

// True depth-sorted 3D planetary sphere with back/front split orbital rings.
function drawOrbit(p, rnd) {
  const cx = 500;
  const cy = 590;
  const coreR = 122;
  const ringA = { rx: 355, ry: 112, rot: -24 };
  const ringB = { rx: 280, ry: 90, rot: 22 };
  const splitRing = (ring, color, width) => {
    const back = `<path d="M ${cx - ring.rx} ${cy} A ${ring.rx} ${ring.ry} 0 0 1 ${cx + ring.rx} ${cy}" fill="none" stroke="${color}" stroke-opacity="0.28" stroke-width="${width}" transform="rotate(${ring.rot} ${cx} ${cy})"/>`;
    const front = `<path d="M ${cx + ring.rx} ${cy} A ${ring.rx} ${ring.ry} 0 0 1 ${cx - ring.rx} ${cy}" fill="none" stroke="${color}" stroke-opacity="0.9" stroke-width="${width + 1}" stroke-linecap="round" transform="rotate(${ring.rot} ${cx} ${cy})" filter="url(#softGlow)"/>`;
    return { back, front };
  };
  const a = splitRing(ringA, hex(p.hot), 4);
  const b = splitRing(ringB, hex(p.soft), 2.5);
  const moons = [ringA, ringB].map((ring, idx) => {
    const theta = between(rnd, 0.25, Math.PI - 0.25);
    const lx = Math.cos(theta) * ring.rx;
    const ly = Math.sin(theta) * ring.ry;
    const rad = (ring.rot * Math.PI) / 180;
    const x = cx + lx * Math.cos(rad) - ly * Math.sin(rad);
    const y = cy + lx * Math.sin(rad) + ly * Math.cos(rad);
    return `<circle cx="${r2(x)}" cy="${r2(y)}" r="${idx === 0 ? 22 : 16}" fill="${idx === 0 ? 'url(#hotOrb)' : 'url(#orb)'}" filter="url(#shadow)"/>`;
  }).join('');
  return `<circle cx="${cx}" cy="${cy}" r="245" fill="url(#halo)" opacity="0.72"/>
    ${a.back}${b.back}
    <circle cx="${cx}" cy="${cy}" r="${coreR}" fill="url(#orb)" filter="url(#shadow)"/>
    <ellipse cx="${cx - 34}" cy="${cy - 40}" rx="42" ry="26" fill="${WHITE}" opacity="0.24" transform="rotate(-25 ${cx - 34} ${cy - 40})"/>
    ${a.front}${b.front}
    ${moons}`;
}

// 3D thick isometric architectural stack rendered strictly bottom-to-top.
function drawLayers(p, rnd) {
  const ox = 500;
  const oy = 320;
  // Render from bottom (i = 3) to top (i = 0) so higher slabs sit cleanly on top.
  const layers = [3, 2, 1, 0].map((i) => {
    const z = (3 - i) * 155 - 420;
    const size = 270 - i * 10;
    const offset = -size / 2;
    const isHighlight = i === 1;
    const colors = isHighlight
      ? { top: hex(p.hotLit), left: hex(p.hot), right: hex(p.hotShade), opacity: 0.98 }
      : { top: hex(p.lit), left: hex(p.primary), right: hex(p.shade), opacity: 0.92 };
    return isoBox(ox, oy, offset, offset, z, size, size, 34, colors);
  }).join('');
  const cubes = [
    { x: -245, y: -15, z: 75 },
    { x: 205, y: -25, z: -135 },
    { x: -225, y: 45, z: -290 }
  ].map((pos, idx) => isoBox(ox, oy, pos.x, pos.y + between(rnd, -18, 18), pos.z, 46, 46, 46, {
    top: idx === 1 ? hex(p.hotLit) : hex(p.soft),
    left: idx === 1 ? hex(p.hot) : hex(p.primary),
    right: idx === 1 ? hex(p.hotShade) : hex(p.shade),
    opacity: 0.96
  })).join('');
  return `<line x1="500" y1="140" x2="500" y2="1060" stroke="${hex(p.glow)}" stroke-opacity="0.38" stroke-width="2.5" stroke-dasharray="6 12"/>
    <circle cx="500" cy="140" r="10" fill="url(#hotOrb)" filter="url(#shadow)"/>
    <g filter="url(#shadow)">${layers}${cubes}</g>`;
}

// 3D extruded wave ribbons with volumetric crest lighting & floating 3D sphere.
function drawWave(p, rnd) {
  const ribbons = [0, 1, 2, 3].map((i) => {
    const base = 420 + i * 145;
    const a = between(rnd, 60, 120);
    const b = between(rnd, 60, 120);
    const topD = `M-60 ${r2(base + a)} C 220 ${r2(base - a)}, 400 ${r2(base + b)}, 640 ${r2(base - b * 0.4)} S 920 ${r2(base + a * 0.7)}, 1060 ${r2(base - b * 0.3)}`;
    const bodyD = `${topD} L1060 1260 L-60 1260 Z`;
    const isHero = i === 1;
    return `<path d="${bodyD}" fill="${isHero ? 'url(#main)' : hex(p.primary)}" opacity="${0.46 - i * 0.04}" filter="url(#shadow)"/>
      <path d="${topD}" fill="none" stroke="${isHero ? hex(p.hotLit) : hex(p.soft)}" stroke-opacity="${isHero ? 0.96 : 0.48}" stroke-width="${isHero ? 6.5 : 2.5}" ${isHero ? 'filter="url(#softGlow)"' : ''}/>`;
  }).join('');
  return `<circle cx="760" cy="295" r="115" fill="url(#halo)" opacity="0.82"/>
    <circle cx="760" cy="295" r="84" fill="url(#orb)" filter="url(#shadow)"/>
    ${ribbons}`;
}

// 3D isometric raised bento blocks sorted back-to-front (painter's algorithm).
function drawGrid(p, rnd) {
  const ox = 500;
  const oy = 470;
  const board = isoBox(ox, oy + 35, -240, -240, -24, 480, 480, 24, {
    top: 'url(#glass)', left: hex(p.deepA), right: hex(p.shade), opacity: 0.82
  });
  const cells = [
    { x: -210, y: -210, dx: 195, dy: 195, dz: 64, hot: true },
    { x: 15, y: -210, dx: 195, dy: 120, dz: 38, hot: false },
    { x: 15, y: -60, dx: 195, dy: 195, dz: 96, hot: false },
    { x: -210, y: 15, dx: 195, dy: 195, dz: 48, hot: false },
    { x: 15, y: 155, dx: 90, dy: 55, dz: 78, hot: true },
    { x: 120, y: 155, dx: 90, dy: 55, dz: 50, hot: false }
  ].sort((a, b) => ((a.x + a.dx / 2) + (a.y + a.dy / 2)) - ((b.x + b.dx / 2) + (b.y + b.dy / 2)));
  const blocks = cells.map((c) => {
    const h = c.dz * between(rnd, 0.9, 1.15);
    const colors = c.hot
      ? { top: hex(p.hotLit), left: hex(p.hot), right: hex(p.hotShade) }
      : { top: hex(p.lit), left: hex(p.primary), right: hex(p.shade) };
    return isoBox(ox, oy, c.x, c.y, 0, c.dx, c.dy, h, colors);
  }).join('');
  return `<circle cx="500" cy="580" r="340" fill="url(#halo)" opacity="0.5"/>
    ${board}
    <g filter="url(#shadow)">${blocks}</g>`;
}

// 3D metallic compass bezel, recessed dial, and 4-facet pyramid needle.
function drawCompass(p, rnd) {
  const cx = 500;
  const cy = 600;
  const ticks = [];
  for (let i = 0; i < 36; i += 1) {
    const angle = (i * 10 * Math.PI) / 180;
    const major = i % 3 === 0;
    const inner = major ? 286 : 306;
    ticks.push(`<line x1="${r2(cx + Math.cos(angle) * inner)}" y1="${r2(cy + Math.sin(angle) * inner)}" x2="${r2(cx + Math.cos(angle) * 332)}" y2="${r2(cy + Math.sin(angle) * 332)}" stroke="${major ? hex(p.hotLit) : WHITE}" stroke-opacity="${major ? 0.85 : 0.3}" stroke-width="${major ? 3.5 : 1.8}" stroke-linecap="round"/>`);
  }
  const angle = between(rnd, -0.7, 0.7);
  const tipX = r2(cx + Math.sin(angle) * 255);
  const tipY = r2(cy - Math.cos(angle) * 255);
  const tailX = r2(cx - Math.sin(angle) * 140);
  const tailY = r2(cy + Math.cos(angle) * 140);
  const rightX = r2(cx + Math.cos(angle) * 46);
  const rightY = r2(cy + Math.sin(angle) * 46);
  const leftX = r2(cx - Math.cos(angle) * 46);
  const leftY = r2(cy - Math.sin(angle) * 46);
  return `<g filter="url(#shadow)">
      <circle cx="${cx}" cy="${cy + 14}" r="378" fill="${hex(p.shade)}"/>
      <circle cx="${cx}" cy="${cy}" r="378" fill="url(#metal)" stroke="${WHITE}" stroke-opacity="0.35" stroke-width="2.5"/>
      <circle cx="${cx}" cy="${cy}" r="338" fill="${hex(p.deepA)}" stroke="${hex(p.shade)}" stroke-width="6"/>
    </g>
    <circle cx="${cx}" cy="${cy}" r="220" fill="url(#halo)" opacity="0.6"/>
    ${ticks.join('')}
    <g filter="url(#shadow)">
      <polygon points="${tipX},${tipY} ${rightX},${rightY} ${cx},${cy}" fill="${hex(p.hotLit)}"/>
      <polygon points="${tipX},${tipY} ${leftX},${leftY} ${cx},${cy}" fill="${hex(p.hot)}"/>
      <polygon points="${tailX},${tailY} ${rightX},${rightY} ${cx},${cy}" fill="${hex(p.lit)}"/>
      <polygon points="${tailX},${tailY} ${leftX},${leftY} ${cx},${cy}" fill="${hex(p.shade)}"/>
    </g>
    <circle cx="${cx}" cy="${cy}" r="34" fill="url(#orb)" filter="url(#shadow)"/>`;
}

// 3D beveled floating glass cards with 3D spheres & non-colliding Z-flow pipes.
// Cards never repeat the slide copy: the flow motif carries the step numbers
// and abstract bars, the wording stays on the slide.
function flowCard(x, y, p, filled, stepNum, rnd) {
  const w = 310;
  const h = 136;
  const depth = 16;
  const bodyFill = filled ? 'url(#main)' : 'url(#glass)';
  const titleMarkup = `<rect x="${x + 94}" y="${y + 42}" width="${r2(between(rnd, 120, 178))}" height="12" rx="6" fill="${WHITE}" opacity="${filled ? 0.92 : 0.62}"/>
       <rect x="${x + 94}" y="${y + 68}" width="${r2(between(rnd, 80, 138))}" height="10" rx="5" fill="${WHITE}" opacity="${filled ? 0.65 : 0.36}"/>
       <rect x="${x + 94}" y="${y + 92}" width="${r2(between(rnd, 60, 110))}" height="8" rx="4" fill="${WHITE}" opacity="0.28"/>`;
  return `<g filter="url(#shadow)">
    <rect x="${x}" y="${y + depth}" width="${w}" height="${h}" rx="26" fill="${filled ? hex(p.shade) : hex(p.deepA)}" opacity="0.92"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="26" fill="${bodyFill}" stroke="${WHITE}" stroke-opacity="${filled ? 0.52 : 0.28}" stroke-width="2"/>
    <circle cx="${x + 50}" cy="${y + 68}" r="26" fill="${filled ? 'url(#orb)' : 'url(#hotOrb)'}"/>
    <text x="${x + 50}" y="${y + 75}" text-anchor="middle" font-family="sans-serif" font-size="20" font-weight="700" fill="${WHITE}">0${stepNum}</text>
    ${titleMarkup}
  </g>`;
}

function drawFlow(p, rnd, _tokens = null) {
  const boxes = [
    { x: 120, y: 220 },
    { x: 560, y: 405 },
    { x: 140, y: 615 },
    { x: 550, y: 820 }
  ];
  const pipes = [
    'M430 288 C 510 288, 500 473, 560 473',
    'M715 557 C 715 620, 295 555, 295 615',
    'M450 683 C 515 683, 495 888, 550 888'
  ];
  const connectors = pipes.map((d) => `<path d="${d}" fill="none" stroke="${hex(p.hot)}" stroke-opacity="0.72" stroke-width="8" stroke-linecap="round" filter="url(#softGlow)"/>
    <path d="${d}" fill="none" stroke="${WHITE}" stroke-opacity="0.65" stroke-width="2.2" stroke-linecap="round"/>`).join('');
  const cards = boxes.map((box, index) => flowCard(box.x, box.y, p, index === 1 || index === 3, index + 1, rnd)).join('');
  return `${connectors}${cards}`;
}

// 3D faceted crystal prism / octahedron starburst with volumetric light cones.
function drawSpark(p, rnd) {
  const cx = 500;
  const cy = 590;
  const facets = [];
  const arms = 8;
  for (let i = 0; i < arms; i += 1) {
    const a0 = (i / arms) * Math.PI * 2 - Math.PI / 2;
    const aMid = a0 + Math.PI / arms;
    const outerR = i % 2 === 0 ? between(rnd, 290, 340) : between(rnd, 210, 250);
    const innerR = 96;
    const tipX = r2(cx + Math.cos(a0) * outerR);
    const tipY = r2(cy + Math.sin(a0) * outerR);
    const rightX = r2(cx + Math.cos(aMid) * innerR);
    const rightY = r2(cy + Math.sin(aMid) * innerR);
    const prevMidX = r2(cx + Math.cos(a0 - Math.PI / arms) * innerR);
    const prevMidY = r2(cy + Math.sin(a0 - Math.PI / arms) * innerR);
    const litColor = i % 2 === 0 ? hex(p.hotLit) : hex(p.soft);
    const darkColor = i % 2 === 0 ? hex(p.hotShade) : hex(p.shade);
    facets.push(`<polygon points="${cx},${cy} ${tipX},${tipY} ${rightX},${rightY}" fill="${litColor}" opacity="0.92"/>`);
    facets.push(`<polygon points="${cx},${cy} ${tipX},${tipY} ${prevMidX},${prevMidY}" fill="${darkColor}" opacity="0.88"/>`);
    facets.push(`<line x1="${cx}" y1="${cy}" x2="${tipX}" y2="${tipY}" stroke="${WHITE}" stroke-opacity="0.6" stroke-width="2"/>`);
  }
  return `<circle cx="${cx}" cy="${cy}" r="360" fill="url(#halo)" opacity="0.8"/>
    <circle cx="${cx}" cy="${cy}" r="340" fill="none" stroke="${WHITE}" stroke-opacity="0.18" stroke-width="2" stroke-dasharray="6 14"/>
    <g filter="url(#shadow)">${facets.join('')}</g>
    <circle cx="${cx}" cy="${cy}" r="66" fill="url(#hotOrb)" filter="url(#shadow)"/>`;
}

// 3D layered terrain ridges, glowing sun sphere & perspective water reflections.
function drawHorizon(p, rnd) {
  const sunX = between(rnd, 440, 560);
  const horizonY = 770;
  return `<clipPath id="sky"><rect x="0" y="0" width="${CANVAS_W}" height="${horizonY}"/></clipPath>
    <g clip-path="url(#sky)">
      <circle cx="${r2(sunX)}" cy="${horizonY}" r="360" fill="url(#halo)" opacity="0.82"/>
      <circle cx="${r2(sunX)}" cy="${horizonY}" r="265" fill="url(#hotOrb)" filter="url(#softGlow)"/>
      <circle cx="${r2(sunX)}" cy="${horizonY}" r="340" fill="none" stroke="${WHITE}" stroke-opacity="0.32" stroke-width="2"/>
      <circle cx="${r2(sunX)}" cy="${horizonY}" r="420" fill="none" stroke="${WHITE}" stroke-opacity="0.16" stroke-width="2" stroke-dasharray="8 16"/>
    </g>
    <path d="M0 ${horizonY} L280 ${horizonY - 95} L510 ${horizonY - 15} L760 ${horizonY - 115} L1000 ${horizonY - 25} V${horizonY} H0 Z" fill="${hex(p.shade)}" opacity="0.85"/>
    <path d="M0 ${horizonY} L280 ${horizonY - 95} L410 ${horizonY} Z" fill="${hex(p.lit)}" opacity="0.32"/>
    <path d="M760 ${horizonY - 115} L630 ${horizonY} L760 ${horizonY} Z" fill="${hex(p.lit)}" opacity="0.34"/>
    <path d="M0 ${horizonY} H1000" stroke="${WHITE}" stroke-opacity="0.55" stroke-width="2.5"/>
    <path d="M0 ${horizonY + 58} C 240 ${horizonY - 18}, 440 ${horizonY + 106}, 660 ${horizonY + 32} S 900 ${horizonY - 14}, 1000 ${horizonY + 52} V1200 H0 Z" fill="${hex(p.primary)}" opacity="0.48"/>
    <path d="M0 ${horizonY + 148} C 260 ${horizonY + 64}, 520 ${horizonY + 195}, 760 ${horizonY + 118} S 940 ${horizonY + 90}, 1000 ${horizonY + 130} V1200 H0 Z" fill="${hex(p.deepC)}" opacity="0.72"/>
    <g stroke="${hex(p.hotLit)}" stroke-opacity="0.78" stroke-width="5" stroke-linecap="round" filter="url(#softGlow)">
      <line x1="${r2(sunX - 140)}" y1="${horizonY + 72}" x2="${r2(sunX + 140)}" y2="${horizonY + 72}"/>
      <line x1="${r2(sunX - 96)}" y1="${horizonY + 114}" x2="${r2(sunX + 96)}" y2="${horizonY + 114}"/>
      <line x1="${r2(sunX - 52)}" y1="${horizonY + 156}" x2="${r2(sunX + 52)}" y2="${horizonY + 156}"/>
      <line x1="${r2(sunX - 20)}" y1="${horizonY + 196}" x2="${r2(sunX + 20)}" y2="${horizonY + 196}"/>
    </g>`;
}

const DRAWER_VARIANTS = {
  network: [drawNetwork, drawNetworkHex, drawNetworkHelix],
  growth: [drawGrowth, drawGrowthSpiral, drawGrowthRocket],
  orbit: [drawOrbit, drawOrbitGyro],
  layers: [drawLayers, drawLayersDiscs, drawLayersPyramid],
  wave: [drawWave, drawWaveFluid],
  grid: [drawGrid, drawGridTowers],
  compass: [drawCompass, drawCompassRadar],
  flow: [drawFlow, drawFlowGears],
  spark: [drawSpark, drawSparkPrism],
  horizon: [drawHorizon, drawHorizonPortal, drawHorizonSkyline],
  shield: [drawShield],
  puzzle: [drawPuzzle],
  hourglass: [drawHourglass],
  brain: [drawBrain]
};

module.exports = {
  svgDefs,
  backgroundLayer,
  frameLayer,
  accentDots,
  DRAWER_VARIANTS
};
