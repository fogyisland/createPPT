// Extended 3D motif variants and special motifs (shield, puzzle, hourglass,
// brain) for the local editorial illustration engine. Uses rich geometric
// primitives (hex prisms, cylinders, pyramids, gears, faceted gems, blobs)
// so illustrations avoid repetitive box-and-circle compositions.
const {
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
  organicBlob
} = require('./visual-shapes');

const WHITE = '#FFFFFF';

// Network Variant 1: 3D Hexagonal Honeycomb Mesh with glowing data conduits.
function drawNetworkHex(p, rnd) {
  const ox = 500;
  const oy = 590;
  const cells = [
    { cx: 0, cy: 0, r: 78, h: 68, hot: true },
    { cx: -145, cy: -84, r: 64, h: 42, hot: false },
    { cx: 145, cy: -84, r: 64, h: 48, hot: false },
    { cx: -145, cy: 84, r: 64, h: 38, hot: false },
    { cx: 145, cy: 84, r: 64, h: 52, hot: true },
    { cx: 0, cy: -168, r: 58, h: 34, hot: false },
    { cx: 0, cy: 168, r: 58, h: 44, hot: false }
  ].sort((a, b) => (a.cx + a.cy) - (b.cx + b.cy));

  const conduits = cells.slice(1).map((cell) => {
    const pt = isoProject(ox, oy, cell.cx, cell.cy, cell.h + 10);
    const hub = isoProject(ox, oy, 0, 0, 78);
    return `<line x1="${hub.x}" y1="${hub.y}" x2="${pt.x}" y2="${pt.y}" stroke="${cell.hot ? hex(p.hot) : hex(p.glow)}" stroke-opacity="0.65" stroke-width="3" stroke-dasharray="6 6"/>`;
  }).join('');

  const prisms = cells.map((cell) => {
    const h = cell.h * between(rnd, 0.9, 1.15);
    const colors = cell.hot
      ? { top: hex(p.hotLit), left: hex(p.hot), right: hex(p.hotShade), litSide: hex(p.hotLit) }
      : { top: hex(p.lit), left: hex(p.primary), right: hex(p.shade), litSide: hex(p.soft) };
    return isoHexPrism(ox, oy, cell.cx, cell.cy, 0, cell.r, h, colors);
  }).join('');

  return `<circle cx="500" cy="570" r="320" fill="url(#halo)" opacity="0.55"/>
    <g filter="url(#shadow)">${prisms}</g>
    ${conduits}
    <circle cx="500" cy="520" r="22" fill="url(#hotOrb)" filter="url(#shadow)"/>`;
}

// Network Variant 2: 3D Dual-Helix Neural Bridge.
function drawNetworkHelix(p, rnd) {
  const cx = 500;
  const startY = 230;
  const stepY = 76;
  const count = 10;
  const amp = between(rnd, 165, 205);
  const rungs = [];
  const strandA = [];
  const strandB = [];

  for (let i = 0; i < count; i += 1) {
    const y = startY + i * stepY;
    const phase = i * 0.65 + 0.4;
    const xA = r2(cx + Math.sin(phase) * amp);
    const xB = r2(cx - Math.sin(phase) * amp);
    const depth = Math.cos(phase);
    strandA.push({ x: xA, y, depth, hot: i % 3 === 0 });
    strandB.push({ x: xB, y, depth: -depth, hot: i % 4 === 1 });
    rungs.push(`<line x1="${xA}" y1="${y}" x2="${xB}" y2="${y}" stroke="${i % 2 === 0 ? hex(p.hot) : hex(p.soft)}" stroke-opacity="0.45" stroke-width="3.5" stroke-linecap="round"/>`);
  }

  const pathFrom = (pts) => pts.map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`).join(' ');
  const nodes = [...strandA, ...strandB].sort((a, b) => a.depth - b.depth).map((n) => {
    const radius = r2(14 + (n.depth + 1) * 6);
    return `<circle cx="${n.x}" cy="${r2(n.y)}" r="${radius}" fill="${n.hot ? 'url(#hotOrb)' : 'url(#orb)'}" filter="url(#shadow)"/>`;
  }).join('');

  return `<circle cx="${cx}" cy="580" r="340" fill="url(#halo)" opacity="0.45"/>
    ${rungs.join('')}
    <path d="${pathFrom(strandA)}" fill="none" stroke="${hex(p.glow)}" stroke-opacity="0.65" stroke-width="5" stroke-linecap="round"/>
    <path d="${pathFrom(strandB)}" fill="none" stroke="${hex(p.hot)}" stroke-opacity="0.65" stroke-width="5" stroke-linecap="round"/>
    ${nodes}`;
}

// Growth Variant 1: 3D Ascending Spiral Terraces (cylinders rising in a helix).
function drawGrowthSpiral(p, _rnd) {
  const ox = 500;
  const oy = 760;
  const steps = 6;
  const items = [];
  const pts = [];
  for (let i = 0; i < steps; i += 1) {
    const angle = -Math.PI * 0.75 + i * 0.55;
    const rad = 165 - i * 14;
    const cx = Math.cos(angle) * rad;
    const cy = Math.sin(angle) * rad;
    const z = i * 74;
    const isPeak = i === steps - 1;
    const colors = isPeak
      ? { top: hex(p.hotLit), left: hex(p.hot), right: hex(p.hotShade) }
      : { top: hex(p.lit), left: hex(p.primary), right: hex(p.shade) };
    items.push({ z, depth: cx + cy, svg: isoCylinder(ox, oy, cx, cy, z, 68 - i * 3, 36 - i * 1.5, 34, colors) });
    pts.push(isoProject(ox, oy, cx, cy, z + 52));
  }
  items.sort((a, b) => a.depth - b.depth);
  const pathD = pts.map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`).join(' ');
  const peak = pts[pts.length - 1];
  return `<circle cx="500" cy="480" r="320" fill="url(#halo)" opacity="0.5"/>
    <g filter="url(#shadow)">${items.map((it) => it.svg).join('')}</g>
    <path d="${pathD}" fill="none" stroke="${hex(p.hot)}" stroke-width="4.5" stroke-dasharray="8 8" filter="url(#softGlow)"/>
    ${isoPyramid(ox, oy, 0, 0, 390, 44, 110, 4, { top: hex(p.hotLit), right: hex(p.hot) })}
    <circle cx="${peak.x}" cy="${r2(peak.y - 16)}" r="16" fill="url(#hotOrb)" filter="url(#shadow)"/>`;
}

// Growth Variant 2: 3D Launch Trajectory & Faceted Spire.
function drawGrowthRocket(p, rnd) {
  const cx = 500;
  const cy = 540;
  const rings = [0, 1, 2].map((i) => {
    const y = 760 - i * 135;
    const rx = 250 - i * 48;
    const ry = 76 - i * 14;
    return `<ellipse cx="${cx}" cy="${y}" rx="${rx}" ry="${ry}" fill="none" stroke="${i === 2 ? hex(p.hot) : hex(p.soft)}" stroke-opacity="${0.32 + i * 0.2}" stroke-width="${3 + i}" stroke-dasharray="${i === 1 ? '10 10' : 'none'}"/>`;
  }).join('');

  const spire = `<g filter="url(#shadow)">
    <polygon points="${cx},190 ${cx - 86},520 ${cx},470" fill="${hex(p.lit)}"/>
    <polygon points="${cx},190 ${cx + 86},520 ${cx},470" fill="${hex(p.primary)}"/>
    <polygon points="${cx - 86},520 ${cx},470 ${cx},660 ${cx - 56},620" fill="${hex(p.soft)}"/>
    <polygon points="${cx + 86},520 ${cx},470 ${cx},660 ${cx + 56},620" fill="${hex(p.shade)}"/>
    <polygon points="${cx - 56},560 ${cx - 135},680 ${cx - 42},630" fill="${hex(p.hot)}"/>
    <polygon points="${cx + 56},560 ${cx + 135},680 ${cx + 42},630" fill="${hex(p.hotShade)}"/>
  </g>`;

  const thrust = `<polygon points="${cx - 32},660 ${cx + 32},660 ${cx},920" fill="url(#halo)" opacity="0.85"/>
    <circle cx="${cx}" cy="390" r="34" fill="url(#hotOrb)" filter="url(#shadow)"/>`;
  const sparks = Array.from({ length: 6 }, (_, i) => {
    const sx = cx + between(rnd, -120, 120);
    const sy = 700 + i * 42;
    return `<circle cx="${r2(sx)}" cy="${r2(sy)}" r="${r2(between(rnd, 5, 11))}" fill="${hex(p.hotLit)}" opacity="0.75"/>`;
  }).join('');

  return `<circle cx="${cx}" cy="${cy}" r="330" fill="url(#halo)" opacity="0.58"/>
    ${rings}${thrust}${spire}${sparks}`;
}

// Orbit Variant 1: 3D Gyroscope / Astrolabe Gimbal Rings around a Faceted Core.
function drawOrbitGyro(p, rnd) {
  const cx = 500;
  const cy = 580;
  const tilts = [-32, 28, 78];
  const rings = tilts.map((deg, idx) => {
    const rx = 340 - idx * 45;
    const ry = 128 - idx * 14;
    const color = idx === 0 ? hex(p.hot) : idx === 1 ? hex(p.soft) : WHITE;
    return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="${color}" stroke-opacity="${idx === 2 ? 0.55 : 0.85}" stroke-width="${5 - idx}" transform="rotate(${deg + between(rnd, -6, 6)} ${cx} ${cy})" filter="url(#softGlow)"/>`;
  }).join('');

  const gem = facetedGem(cx, cy, 118, 134, 8, 15, {
    lit: hex(p.hotLit),
    mid: hex(p.hot),
    shade: hex(p.primary),
    deep: hex(p.shade),
    top: hex(p.soft)
  });

  return `<circle cx="${cx}" cy="${cy}" r="280" fill="url(#halo)" opacity="0.65"/>
    ${rings}
    <g filter="url(#shadow)">${gem}</g>`;
}

// Layers Variant 1: 3D Floating Cylinder Disk Stack.
function drawLayersDiscs(p, rnd) {
  const ox = 500;
  const oy = 460;
  const discs = [3, 2, 1, 0].map((i) => {
    const z = (3 - i) * 145 - 320;
    const rx = 225 - i * 18;
    const ry = 94 - i * 7;
    const isHot = i === 1;
    const colors = isHot
      ? { top: hex(p.hotLit), left: hex(p.hot), right: hex(p.hotShade), opacity: 0.96 }
      : { top: hex(p.lit), left: hex(p.primary), right: hex(p.shade), opacity: 0.9 };
    return isoCylinder(ox, oy, 0, 0, z, rx, ry, 34, colors);
  }).join('');

  const pillars = [-140, 140].map((dx) => `<line x1="${ox + dx}" y1="220" x2="${ox + dx}" y2="920" stroke="${hex(p.soft)}" stroke-opacity="0.32" stroke-width="2.5" stroke-dasharray="6 10"/>`).join('');
  const orb = `<circle cx="${ox}" cy="${r2(220 + between(rnd, -12, 12))}" r="24" fill="url(#hotOrb)" filter="url(#shadow)"/>`;
  return `<circle cx="500" cy="570" r="320" fill="url(#halo)" opacity="0.45"/>
    ${pillars}
    <g filter="url(#shadow)">${discs}</g>
    ${orb}`;
}

// Layers Variant 2: 3D Stepped Ziggurat Pyramid.
function drawLayersPyramid(p, rnd) {
  const ox = 500;
  const oy = 560;
  const tiers = [
    { size: 360, z: -260, h: 64, hot: false },
    { size: 270, z: -170, h: 64, hot: false },
    { size: 185, z: -80, h: 64, hot: true },
    { size: 105, z: 10, h: 60, hot: false }
  ];
  const boxes = tiers.map((t) => {
    const off = -t.size / 2;
    const colors = t.hot
      ? { top: hex(p.hotLit), left: hex(p.hot), right: hex(p.hotShade) }
      : { top: hex(p.lit), left: hex(p.primary), right: hex(p.shade) };
    return isoBox(ox, oy, off, off, t.z, t.size, t.size, t.h, colors);
  }).join('');
  const apex = isoPyramid(ox, oy, 0, 0, 88 + between(rnd, -6, 6), 54, 105, 4, {
    top: hex(p.hotLit),
    right: hex(p.hot)
  });
  return `<circle cx="500" cy="540" r="340" fill="url(#halo)" opacity="0.52"/>
    <g filter="url(#shadow)">${boxes}${apex}</g>`;
}

// Wave Variant 1: 3D Fluid Organic Blobs & Neon Contour Ribbons.
function drawWaveFluid(p, rnd) {
  const b1 = organicBlob(480, 560, 290, 8, rnd, 'url(#main)', 0.45);
  const b2 = organicBlob(530, 590, 220, 7, rnd, hex(p.hot), 0.28);
  const b3 = organicBlob(470, 530, 155, 6, rnd, 'url(#glass)', 0.55);
  const arcs = [0, 1, 2, 3].map((i) => {
    const y = 360 + i * 115;
    return `<path d="M 80 ${y} Q 340 ${y - 110}, 520 ${y} T 920 ${y - 40}" fill="none" stroke="${i === 1 ? hex(p.hotLit) : hex(p.soft)}" stroke-opacity="${i === 1 ? 0.92 : 0.48}" stroke-width="${i === 1 ? 5 : 2.5}" filter="${i === 1 ? 'url(#softGlow)' : 'none'}"/>`;
  }).join('');
  return `<circle cx="500" cy="560" r="340" fill="url(#halo)" opacity="0.5"/>
    <g filter="url(#shadow)">${b1}${b2}${b3}</g>
    ${arcs}
    <circle cx="670" cy="360" r="46" fill="url(#hotOrb)" filter="url(#shadow)"/>`;
}

// Grid Variant 1: 3D Isometric Data Cityscape / Towers.
function drawGridTowers(p, rnd) {
  const ox = 500;
  const oy = 560;
  const towers = [];
  for (let gx = -2; gx <= 1; gx += 1) {
    for (let gy = -2; gy <= 1; gy += 1) {
      const x = gx * 105;
      const y = gy * 105;
      const h = between(rnd, 60, 290);
      const hot = (gx + gy) % 3 === 0;
      towers.push({
        depth: x + y,
        svg: isoBox(ox, oy, x, y, -120, 74, 74, h, hot
          ? { top: hex(p.hotLit), left: hex(p.hot), right: hex(p.hotShade) }
          : { top: hex(p.lit), left: hex(p.primary), right: hex(p.shade) })
      });
    }
  }
  towers.sort((a, b) => a.depth - b.depth);
  return `<circle cx="500" cy="520" r="340" fill="url(#halo)" opacity="0.48"/>
    <g filter="url(#shadow)">${towers.map((t) => t.svg).join('')}</g>`;
}

// Compass Variant 1: 3D Radar / Sonar Target Scope.
function drawCompassRadar(p, rnd) {
  const cx = 500;
  const cy = 580;
  const rings = [110, 200, 290, 370].map((r, i) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${i === 2 ? hex(p.hot) : WHITE}" stroke-opacity="${i === 2 ? 0.65 : 0.22}" stroke-width="${i === 2 ? 2.5 : 1.5}" stroke-dasharray="${i % 2 === 1 ? '8 10' : 'none'}"/>`).join('');
  const sweepAngle = between(rnd, -0.8, 0.8);
  const x1 = r2(cx + Math.cos(sweepAngle) * 370);
  const y1 = r2(cy + Math.sin(sweepAngle) * 370);
  const x2 = r2(cx + Math.cos(sweepAngle + 0.65) * 370);
  const y2 = r2(cy + Math.sin(sweepAngle + 0.65) * 370);
  const blips = [0, 1, 2, 3].map((i) => {
    const a = sweepAngle + i * 1.4;
    const dist = 135 + i * 52;
    return `<circle cx="${r2(cx + Math.cos(a) * dist)}" cy="${r2(cy + Math.sin(a) * dist)}" r="${i === 0 ? 16 : 10}" fill="url(#hotOrb)" filter="url(#shadow)"/>`;
  }).join('');

  return `<circle cx="${cx}" cy="${cy}" r="370" fill="${hex(p.deepA)}" opacity="0.72" filter="url(#shadow)"/>
    <path d="M ${cx} ${cy} L ${x1} ${y1} A 370 370 0 0 1 ${x2} ${y2} Z" fill="${hex(p.hot)}" opacity="0.28"/>
    ${rings}
    <line x1="${cx - 380}" y1="${cy}" x2="${cx + 380}" y2="${cy}" stroke="${WHITE}" stroke-opacity="0.18" stroke-width="1.5"/>
    <line x1="${cx}" y1="${cy - 380}" x2="${cx}" y2="${cy + 380}" stroke="${WHITE}" stroke-opacity="0.18" stroke-width="1.5"/>
    ${blips}
    <circle cx="${cx}" cy="${cy}" r="24" fill="url(#orb)" filter="url(#shadow)"/>`;
}

// Flow Variant 1: 3D Interlocking Mechanical Gears.
function drawFlowGears(p, rnd) {
  const rot = between(rnd, 0, 30);
  const g1 = gear3D(390, 480, 175, 140, 46, 12, rot, 24, {
    face: 'url(#main)',
    shade: hex(p.shade),
    bore: hex(p.deepA)
  });
  const g2 = gear3D(645, 675, 138, 108, 36, 10, -rot + 18, 22, {
    face: hex(p.hot),
    shade: hex(p.hotShade),
    bore: hex(p.deepA)
  });
  const g3 = gear3D(370, 770, 96, 74, 24, 8, rot * 1.3, 18, {
    face: hex(p.soft),
    shade: hex(p.primary),
    bore: hex(p.deepA)
  });
  return `<circle cx="500" cy="600" r="340" fill="url(#halo)" opacity="0.5"/>
    <g filter="url(#shadow)">${g1}${g2}${g3}</g>`;
}

// Spark Variant 1: 3D Prism Light Dispersion.
function drawSparkPrism(p, rnd) {
  const cx = 500;
  const cy = 580;
  const rays = [-95, -45, 5, 55, 105].map((dy, idx) => {
    const color = idx % 2 === 0 ? hex(p.hotLit) : hex(p.soft);
    return `<polygon points="${cx + 20},${cy - 20} 960,${cy + dy - 26} 960,${cy + dy + 14}" fill="${color}" opacity="${r2(0.28 + idx * 0.08)}"/>`;
  }).join('');
  const beam = `<line x1="40" y1="${r2(cy + between(rnd, 35, 65))}" x2="${cx - 75}" y2="${cy}" stroke="${WHITE}" stroke-opacity="0.88" stroke-width="10" stroke-linecap="round" filter="url(#softGlow)"/>`;
  const prism = `<g filter="url(#shadow)">
    <polygon points="${cx},${cy - 220} ${cx - 190},${cy + 145} ${cx + 150},${cy + 145}" fill="url(#glass)" stroke="${WHITE}" stroke-opacity="0.65" stroke-width="3"/>
    <polygon points="${cx},${cy - 220} ${cx + 150},${cy + 145} ${cx + 220},${cy + 105}" fill="${hex(p.primary)}" opacity="0.55"/>
  </g>`;
  return `<circle cx="${cx}" cy="${cy}" r="320" fill="url(#halo)" opacity="0.52"/>
    ${rays}${beam}${prism}
    <circle cx="${cx - 10}" cy="${cy + 15}" r="26" fill="url(#hotOrb)" filter="url(#shadow)"/>`;
}

// Horizon Variant 1: 3D Portal Archway & Stepping Stones.
function drawHorizonPortal(p, rnd) {
  const cx = 500;
  const arch = `<g filter="url(#shadow)">
    <path d="M 270 860 L 270 480 A 230 230 0 0 1 730 480 L 730 860 L 645 860 L 645 480 A 145 145 0 0 0 355 480 L 355 860 Z" fill="url(#main)" stroke="${WHITE}" stroke-opacity="0.45" stroke-width="2.5"/>
  </g>`;
  const sun = `<circle cx="${cx}" cy="${r2(480 + between(rnd, -20, 20))}" r="110" fill="url(#hotOrb)" filter="url(#softGlow)"/>`;
  const stones = [0, 1, 2].map((i) => {
    const y = 760 + i * 95;
    const rx = 95 + i * 42;
    return isoCylinder(cx, y, 0, 0, 0, rx, 26 + i * 8, 18, {
      top: i === 0 ? hex(p.hotLit) : hex(p.soft),
      left: hex(p.primary),
      right: hex(p.shade)
    });
  }).join('');
  return `<circle cx="${cx}" cy="490" r="320" fill="url(#halo)" opacity="0.65"/>
    ${sun}${arch}
    <g filter="url(#shadow)">${stones}</g>`;
}

// Horizon Variant 2: isometric city skyline + forward route. The cover page
// used to be a sphere in every deck; this variant gives the cover a skyline
// so the hero object is not always a circle.
function drawHorizonSkyline(p, rnd) {
  const ox = 500;
  const oy = 700;
  const blocks = [];
  for (let gx = -4; gx <= 3; gx += 1) {
    const height = between(rnd, 120, 420);
    const hot = Math.abs(gx) === 1;
    blocks.push({
      depth: gx,
      svg: isoBox(ox, oy, gx * 92, 0, -110, 62, 62, height, hot
        ? { top: hex(p.hotLit), left: hex(p.hot), right: hex(p.hotShade) }
        : { top: hex(p.soft), left: hex(p.primary), right: hex(p.shade) })
    });
  }
  blocks.sort((a, b) => a.depth - b.depth);
  const landmark = `<g filter="url(#shadow)">
    ${isoBox(ox, oy, -46, -46, -110, 52, 52, 560, {
      top: hex(p.hot), left: hex(p.lit), right: hex(p.shade)
    })}
  </g>`;
  const route = `<path d="M 90 1046 C 320 966, 660 996, 912 1016" fill="none" stroke="${hex(p.hot)}" stroke-opacity="0.75" stroke-width="7" stroke-linecap="round" stroke-dasharray="26 20"/>
    <circle cx="90" cy="1046" r="10" fill="${hex(p.hotLit)}"/>
    <circle cx="912" cy="1016" r="10" fill="${hex(p.hotLit)}"/>`;
  return `<g filter="url(#shadow)">${blocks.map((b) => b.svg).join('')}</g>
    ${landmark}${route}
    <path d="M 0 880 L 1000 880 L 1000 1200 L 0 1200 Z" fill="${hex(p.deepB)}" opacity="0.5"/>`;
}

// NEW MOTIF: Shield (安全护盾) - 3D Faceted Shield & Security Vault.
function drawShield(p, rnd) {
  const cx = 500;
  const cy = 575;
  const mode = pickVariant(rnd, 2);
  if (mode === 1) {
    const rings = [330, 255, 180].map((r, i) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${i === 1 ? hex(p.hot) : hex(p.soft)}" stroke-opacity="${0.35 + i * 0.2}" stroke-width="${18 - i * 4}" stroke-dasharray="${i === 0 ? '48 24' : '82 18'}"/>`).join('');
    const gem = facetedGem(cx, cy, 120, 120, 6, 30, {
      lit: hex(p.hotLit), mid: hex(p.hot), shade: hex(p.primary), deep: hex(p.shade), top: hex(p.soft)
    });
    return `<circle cx="${cx}" cy="${cy}" r="340" fill="url(#halo)" opacity="0.58"/>
      ${rings}
      <g filter="url(#shadow)">${gem}</g>`;
  }
  return `<circle cx="${cx}" cy="${cy}" r="330" fill="url(#halo)" opacity="0.6"/>
    <g filter="url(#shadow)">
      <path d="M ${cx} 225 L 745 320 V 555 C 745 740, 625 885, ${cx} 955 C 375 885, 255 740, 255 555 V 320 Z" fill="${hex(p.shade)}" opacity="0.88"/>
      <path d="M ${cx} 225 L 745 320 V 555 C 745 740, 625 885, ${cx} 955 Z" fill="${hex(p.primary)}" opacity="0.9"/>
      <path d="M ${cx} 225 L 255 320 V 555 C 255 740, 375 885, ${cx} 955 Z" fill="${hex(p.lit)}" opacity="0.9"/>
      <path d="M ${cx} 295 L 675 372 V 550 C 675 692, 582 812, ${cx} 870 C 418 812, 325 692, 325 550 V 372 Z" fill="url(#glass)" stroke="${WHITE}" stroke-opacity="0.55" stroke-width="2.5"/>
    </g>
    <circle cx="${cx}" cy="560" r="64" fill="url(#hotOrb)" filter="url(#shadow)"/>
    <polyline points="${cx - 26},560 ${cx - 6},582 ${cx + 32},538" fill="none" stroke="${WHITE}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`;
}

// NEW MOTIF: Puzzle (协同拼图) - 3D Interlocking Isometric Modules.
function drawPuzzle(p, rnd) {
  const ox = 500;
  const oy = 560;
  const gap = between(rnd, 24, 48);
  const modules = [
    { x: -160 - gap, y: -160 - gap, z: 0, dx: 150, dy: 150, dz: 65, hot: false },
    { x: 10 + gap, y: -160 - gap, z: 25, dx: 150, dy: 150, dz: 65, hot: true },
    { x: -160 - gap, y: 10 + gap, z: 15, dx: 150, dy: 150, dz: 65, hot: true },
    { x: 10 + gap, y: 10 + gap, z: 55, dx: 150, dy: 150, dz: 85, hot: false }
  ].sort((a, b) => (a.x + a.y) - (b.x + b.y));

  const boxes = modules.map((m) => isoBox(ox, oy, m.x, m.y, m.z, m.dx, m.dy, m.dz, m.hot
    ? { top: hex(p.hotLit), left: hex(p.hot), right: hex(p.hotShade) }
    : { top: hex(p.lit), left: hex(p.primary), right: hex(p.shade) })).join('');
  const centerGem = isoPyramid(ox, oy, 0, 0, 110, 48, 95, 6, {
    top: hex(p.hotLit), right: hex(p.hot)
  });

  return `<circle cx="500" cy="560" r="330" fill="url(#halo)" opacity="0.52"/>
    <g filter="url(#shadow)">${boxes}${centerGem}</g>`;
}

// NEW MOTIF: Hourglass (效率时间) - 3D Glass Hourglass & Orbital Chronometer.
function drawHourglass(p, rnd) {
  const cx = 500;
  const cy = 580;
  const mode = pickVariant(rnd, 2);
  if (mode === 1) {
    const segs = [0, 1, 2, 3].map((i) => {
      const a0 = i * 90 + 12;
      const r = 270 - i * 32;
      return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${i === 0 ? hex(p.hot) : hex(p.soft)}" stroke-opacity="0.78" stroke-width="${14 - i * 2}" stroke-dasharray="${Math.round(r * 2.2)} ${Math.round(r * 4)}" transform="rotate(${a0} ${cx} ${cy})" stroke-linecap="round"/>`;
    }).join('');
    return `<circle cx="${cx}" cy="${cy}" r="330" fill="url(#halo)" opacity="0.58"/>
      ${segs}
      <circle cx="${cx}" cy="${cy}" r="76" fill="url(#hotOrb)" filter="url(#shadow)"/>`;
  }
  const topCap = isoCylinder(cx, 275, 0, 0, 0, 190, 46, 26, { top: hex(p.lit), left: hex(p.primary), right: hex(p.shade) });
  const botCap = isoCylinder(cx, 885, 0, 0, 0, 190, 46, 26, { top: hex(p.lit), left: hex(p.primary), right: hex(p.shade) });
  return `<circle cx="${cx}" cy="${cy}" r="330" fill="url(#halo)" opacity="0.55"/>
    <g filter="url(#shadow)">
      <path d="M 335 290 L 665 290 L 522 575 L 665 870 L 335 870 L 478 575 Z" fill="url(#glass)" stroke="${WHITE}" stroke-opacity="0.52" stroke-width="3"/>
      <polygon points="370,350 630,350 500,560" fill="${hex(p.hot)}" opacity="0.72"/>
      <polygon points="500,660 635,855 365,855" fill="${hex(p.hotLit)}" opacity="0.88"/>
      ${topCap}${botCap}
    </g>
    <circle cx="${cx}" cy="580" r="14" fill="url(#hotOrb)"/>`;
}

// NEW MOTIF: Brain (智能引擎) - 3D Neural Core & Processor Die.
function drawBrain(p, rnd) {
  const cx = 500;
  const cy = 570;
  const mode = pickVariant(rnd, 2);
  if (mode === 1) {
    const ox = 500;
    const oy = 570;
    const board = isoBox(ox, oy, -210, -210, -24, 420, 420, 28, {
      top: hex(p.deepA), left: hex(p.primary), right: hex(p.shade), opacity: 0.92
    });
    const die = isoBox(ox, oy, -95, -95, 4, 190, 190, 56, {
      top: hex(p.hotLit), left: hex(p.hot), right: hex(p.hotShade)
    });
    const pins = [-140, -50, 50, 140].map((pos) => isoBox(ox, oy, pos, -245, -16, 26, 35, 16, {
      top: hex(p.soft), left: hex(p.lit), right: hex(p.shade)
    })).join('');
    return `<circle cx="${cx}" cy="${cy}" r="330" fill="url(#halo)" opacity="0.6"/>
      <g filter="url(#shadow)">${board}${pins}${die}</g>`;
  }
  const nodes = [];
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const r = between(rnd, 210, 275);
    nodes.push({ x: r2(cx + Math.cos(a) * r), y: r2(cy + Math.sin(a) * r), hot: i % 2 === 0 });
  }
  const links = nodes.map((n) => `<line x1="${cx}" y1="${cy}" x2="${n.x}" y2="${n.y}" stroke="${n.hot ? hex(p.hot) : hex(p.soft)}" stroke-opacity="0.62" stroke-width="3"/>`).join('');
  const gem = facetedGem(cx, cy, 130, 130, 10, 18, {
    lit: hex(p.hotLit), mid: hex(p.hot), shade: hex(p.primary), deep: hex(p.shade), top: hex(p.soft)
  });
  const outerNodes = nodes.map((n) => `<circle cx="${n.x}" cy="${n.y}" r="18" fill="${n.hot ? 'url(#hotOrb)' : 'url(#orb)'}" filter="url(#shadow)"/>`).join('');
  return `<circle cx="${cx}" cy="${cy}" r="340" fill="url(#halo)" opacity="0.62"/>
    ${links}
    <g filter="url(#shadow)">${gem}</g>
    ${outerNodes}`;
}

module.exports = {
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
};
