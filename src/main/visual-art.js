// Local editorial illustration engine. Every slide visual is generated as a
// self-contained SVG/HTML scene from theme tokens — no remote image API, no
// bundled bitmap assets — and rasterised by an offscreen Chromium window.
const { mixColors, ensureContrast } = require('./themes').colorUtils;

const CANVAS_W = 1000;
const CANVAS_H = 1200;
// Every illustration is painted on this 5:6 portrait canvas, and every
// placement frame (cover panel, split / bleed column, preview pane) uses the
// same ratio, so `cover` cropping never cuts the artwork.
const CANVAS_ASPECT = CANVAS_W / CANVAS_H;
const DEEPEST = '#070B14';
const WHITE = '#FFFFFF';

const MOTIFS = [
  {
    id: 'network',
    label: '连接网络',
    hint: '连接、生态、协同、平台',
    keywords: ['生态', '协同', '连接', '网络', '平台', '合作', '团队', '系统', '互联', '智能']
  },
  {
    id: 'growth',
    label: '增长阶梯',
    hint: '增长、提升、成效、业绩',
    keywords: ['增长', '提升', '成效', '效率', '业绩', '收益', '增幅', '速度', '翻倍', '成长']
  },
  {
    id: 'orbit',
    label: '战略轨道',
    hint: '战略、聚焦、愿景、核心',
    keywords: ['战略', '聚焦', '愿景', '核心', '定位', '使命', '全局', '长期', '格局']
  },
  {
    id: 'layers',
    label: '分层架构',
    hint: '架构、体系、平台、底座',
    keywords: ['架构', '体系', '平台', '底座', '能力', '基础设施', '技术', '中台', '系统']
  },
  {
    id: 'wave',
    label: '趋势浪潮',
    hint: '趋势、变革、转型、周期',
    keywords: ['趋势', '变革', '转型', '浪潮', '周期', '演变', '迭代', '演进', '升级']
  },
  {
    id: 'grid',
    label: '数据矩阵',
    hint: '数据、分析、指标、矩阵',
    keywords: ['数据', '分析', '指标', '矩阵', '评估', '统计', '调研', '报表', '监测']
  },
  {
    id: 'compass',
    label: '方向罗盘',
    hint: '方向、路径、指南、决策',
    keywords: ['方向', '路径', '指南', '决策', '导航', '路线', '怎么走', '策略', '选择']
  },
  {
    id: 'flow',
    label: '流程模块',
    hint: '流程、实施、落地、步骤',
    keywords: ['流程', '实施', '落地', '步骤', '阶段', '推进', '行动', '方案', '计划']
  },
  {
    id: 'spark',
    label: '创新火花',
    hint: '创新、洞察、突破、机会',
    keywords: ['创新', '洞察', '灵感', '突破', '机会', '亮点', '价值', '赋能', '重塑', '关键']
  },
  {
    id: 'horizon',
    label: '未来地平线',
    hint: '未来、展望、机遇、新篇',
    keywords: ['未来', '展望', '机遇', '新篇', '远景', '启航', '下一个', '三年', '明天', '希冀']
  }
];

const MOTIF_IDS = MOTIFS.map((motif) => motif.id);

function hashString(value) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function seededRandom(seedText) {
  let state = hashString(String(seedText || 'slide')) || 1;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normalizeMotif(value) {
  const key = String(value || '').trim().toLowerCase();
  return MOTIF_IDS.includes(key) ? key : '';
}

function pageText(page) {
  const content = Array.isArray(page && page.content) ? page.content : [];
  return [page && page.title, page && page.summary, ...content.map((item) => (typeof item === 'string' ? item : item && item.text))]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

function pickDifferentMotif(index, previousMotif) {
  const candidate = MOTIFS[index % MOTIFS.length].id;
  return candidate === previousMotif ? MOTIFS[(index + 1) % MOTIFS.length].id : candidate;
}

function selectMotif(page, index = 0, previousMotif = '') {
  const explicit = normalizeMotif(page && (page.visual || page.motif));
  if (explicit && explicit !== previousMotif) return explicit;
  const text = pageText(page);
  const scored = MOTIFS.map((motif) => ({
    id: motif.id,
    score: motif.keywords.reduce((total, word) => total + text.split(word).length - 1, 0)
  })).sort((a, b) => b.score - a.score);
  if (scored[0].score > 0) {
    const fresh = scored.find((item) => item.score > 0 && item.id !== previousMotif)
      || scored.find((item) => item.id !== previousMotif);
    return (fresh || scored[0]).id;
  }
  const seed = hashString(`${(page && page.title) || ''}#${index}`);
  return pickDifferentMotif(seed, previousMotif);
}

function describeMotifGuides() {
  return MOTIFS.map((motif) => `- ${motif.id}（${motif.label}）：${motif.hint}`).join('\n');
}

function motifLabel(id) {
  const found = MOTIFS.find((motif) => motif.id === id);
  return found ? found.label : '';
}

function r2(value) {
  return Math.round(value * 100) / 100;
}

function between(rnd, min, max) {
  return min + rnd() * (max - min);
}

function hex(color) {
  return `#${String(color).replace(/^#/, '')}`;
}

function buildPalette(theme) {
  return {
    deepA: mixColors(theme.secondary, DEEPEST, 0.6),
    deepB: mixColors(theme.primary, DEEPEST, 0.8),
    deepC: mixColors(theme.accent, DEEPEST, 0.72),
    primary: theme.primary,
    mid: theme.secondary,
    glow: theme.accent,
    hot: ensureContrast(theme.accent, mixColors(theme.primary, DEEPEST, 0.8), 4.2, 'FFFFFF'),
    soft: mixColors(theme.accent, 'FFFFFF', 0.35)
  };
}

function svgDefs(p) {
  return `<defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${hex(p.deepB)}"/>
      <stop offset="0.52" stop-color="${hex(p.deepA)}"/>
      <stop offset="1" stop-color="${hex(p.deepC)}"/>
    </linearGradient>
    <radialGradient id="halo" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="${hex(p.glow)}" stop-opacity="0.8"/>
      <stop offset="0.55" stop-color="${hex(p.primary)}" stop-opacity="0.32"/>
      <stop offset="1" stop-color="${hex(p.deepB)}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="main" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${hex(p.soft)}"/>
      <stop offset="1" stop-color="${hex(p.primary)}"/>
    </linearGradient>
    <linearGradient id="bar" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${hex(p.soft)}"/>
      <stop offset="1" stop-color="${hex(p.primary)}"/>
    </linearGradient>
    <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${DEEPEST}" stop-opacity="0"/>
      <stop offset="1" stop-color="${DEEPEST}" stop-opacity="0.58"/>
    </linearGradient>
    <pattern id="grid" width="56" height="56" patternUnits="userSpaceOnUse">
      <path d="M56 0H0V56" fill="none" stroke="${WHITE}" stroke-opacity="0.07" stroke-width="1"/>
    </pattern>
    <filter id="blur" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="26"/>
    </filter>
  </defs>`;
}

function backgroundLayer(p, rnd) {
  const haloX = between(rnd, 160, 840);
  const haloY = between(rnd, 200, 520);
  const haloR = between(rnd, 340, 470);
  const blurX = between(rnd, 120, 880);
  const blurY = between(rnd, 760, 1040);
  return `<rect width="${CANVAS_W}" height="${CANVAS_H}" fill="url(#bg)"/>
    <rect width="${CANVAS_W}" height="${CANVAS_H}" fill="url(#grid)"/>
    <circle cx="${r2(haloX)}" cy="${r2(haloY)}" r="${r2(haloR)}" fill="url(#halo)" opacity="0.86"/>
    <circle cx="${r2(blurX)}" cy="${r2(blurY)}" r="${r2(between(rnd, 220, 320))}" fill="${hex(p.glow)}" opacity="0.14" filter="url(#blur)"/>
    <rect y="820" width="${CANVAS_W}" height="380" fill="url(#fade)"/>`;
}

function frameLayer(p) {
  return `<g fill="none" stroke="${WHITE}" stroke-opacity="0.14">
      <rect x="48" y="48" width="904" height="1104" rx="38"/>
    </g>
    <g fill="${hex(p.hot)}">
      <circle cx="90" cy="88" r="5" opacity="0.9"/>
      <circle cx="110" cy="88" r="5" opacity="0.45"/>
      <circle cx="130" cy="88" r="5" opacity="0.25"/>
    </g>`;
}

function accentDots(p, rnd) {
  const dots = [];
  for (let i = 0; i < 5; i += 1) {
    dots.push(`<circle cx="${r2(between(rnd, 80, 920))}" cy="${r2(between(rnd, 90, 1110))}" r="${r2(between(rnd, 2, 5))}" fill="${hex(p.soft)}" opacity="0.35"/>`);
  }
  return dots.join('');
}

function drawNetwork(p, rnd) {
  const nodes = [];
  for (let i = 0; i < 15; i += 1) {
    nodes.push({
      x: between(rnd, 190, 810),
      y: between(rnd, 260, 960),
      r: between(rnd, 7, 17),
      hot: rnd() > 0.72
    });
  }
  const hub = { x: 520, y: 610, r: 64 };
  const lines = [];
  nodes.forEach((node, i) => {
    const dist = Math.hypot(node.x - hub.x, node.y - hub.y);
    if (dist < 320) {
      lines.push(`<line x1="${r2(hub.x)}" y1="${r2(hub.y)}" x2="${r2(node.x)}" y2="${r2(node.y)}" stroke="${hex(p.glow)}" stroke-opacity="0.34" stroke-width="2"/>`);
    }
    for (let j = i + 1; j < nodes.length; j += 1) {
      const other = nodes[j];
      if (Math.hypot(node.x - other.x, node.y - other.y) < 230) {
        lines.push(`<line x1="${r2(node.x)}" y1="${r2(node.y)}" x2="${r2(other.x)}" y2="${r2(other.y)}" stroke="${WHITE}" stroke-opacity="0.16" stroke-width="1.5"/>`);
      }
    }
  });
  const circles = nodes.map((node) => `<circle cx="${r2(node.x)}" cy="${r2(node.y)}" r="${r2(node.r)}" fill="${node.hot ? hex(p.hot) : hex(p.soft)}" opacity="${node.hot ? 0.95 : 0.82}"/>
    <circle cx="${r2(node.x)}" cy="${r2(node.y)}" r="${r2(node.r * 2.4)}" fill="none" stroke="${WHITE}" stroke-opacity="0.12"/>`).join('');
  return `${lines.join('')}
    <circle cx="${hub.x}" cy="${hub.y}" r="170" fill="none" stroke="${hex(p.glow)}" stroke-opacity="0.22" stroke-dasharray="6 14"/>
    <circle cx="${hub.x}" cy="${hub.y}" r="${hub.r + 34}" fill="${hex(p.primary)}" opacity="0.22"/>
    <circle cx="${hub.x}" cy="${hub.y}" r="${hub.r}" fill="url(#main)"/>
    <circle cx="${hub.x - 20}" cy="${hub.y - 22}" r="18" fill="${WHITE}" opacity="0.35"/>
    ${circles}`;
}

function drawGrowth(p, rnd) {
  const baseY = 980;
  const heights = [190, 280, 370, 470, 590];
  const bars = [];
  const points = [];
  for (let i = 0; i < heights.length; i += 1) {
    const h = heights[i] * between(rnd, 0.92, 1.04);
    const x = 140 + i * 152;
    const y = baseY - h;
    points.push(`${r2(x + 59)} ${r2(y - 26)}`);
    const fill = i === heights.length - 1 ? hex(p.hot) : 'url(#bar)';
    bars.push(`<rect x="${x}" y="${r2(y)}" width="118" height="${r2(h)}" rx="20" fill="${fill}" opacity="${i === heights.length - 1 ? 0.96 : 0.86}"/>`);
  }
  const guides = [300, 480, 660, 840].map((y) => `<line x1="110" y1="${y}" x2="890" y2="${y}" stroke="${WHITE}" stroke-opacity="0.1" stroke-dasharray="4 12"/>`).join('');
  const trend = `<polyline points="${points.join(' ')}" fill="none" stroke="${hex(p.hot)}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="${points[4].split(' ')[0]}" cy="${points[4].split(' ')[1]}" r="16" fill="${hex(p.hot)}"/>
    <circle cx="${points[4].split(' ')[0]}" cy="${points[4].split(' ')[1]}" r="32" fill="none" stroke="${hex(p.hot)}" stroke-opacity="0.4" stroke-width="3"/>`;
  return `${guides}
    <line x1="110" y1="${baseY + 4}" x2="890" y2="${baseY + 4}" stroke="${WHITE}" stroke-opacity="0.28" stroke-width="2"/>
    ${bars.join('')}
    ${trend}
    <circle cx="820" cy="300" r="46" fill="none" stroke="${hex(p.glow)}" stroke-opacity="0.5" stroke-width="3"/>
    <circle cx="820" cy="300" r="22" fill="${hex(p.glow)}" opacity="0.72"/>`;
}

function drawOrbit(p, rnd) {
  const cx = 500;
  const cy = 610;
  const rings = [140, 230, 320, 410];
  const ringMarkup = rings.map((radius, i) => `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="${WHITE}" stroke-opacity="${0.12 + i * 0.04}" stroke-width="${i === 1 ? 3 : 2}" ${i === 2 ? 'stroke-dasharray="10 16"' : ''}/>`).join('');
  const dots = rings.map((radius, i) => {
    const angle = between(rnd, 0, Math.PI * 2);
    const size = 12 + i * 3;
    return `<circle cx="${r2(cx + Math.cos(angle) * radius)}" cy="${r2(cy + Math.sin(angle) * radius)}" r="${size}" fill="${i % 2 === 0 ? hex(p.hot) : hex(p.soft)}" opacity="0.92"/>
      <circle cx="${r2(cx + Math.cos(angle) * radius)}" cy="${r2(cy + Math.sin(angle) * radius)}" r="${size + 12}" fill="none" stroke="${WHITE}" stroke-opacity="0.18"/>`;
  }).join('');
  return `${ringMarkup}
    <circle cx="${cx}" cy="${cy}" r="210" fill="url(#halo)" opacity="0.7"/>
    <circle cx="${cx}" cy="${cy}" r="118" fill="url(#main)"/>
    <ellipse cx="${cx - 36}" cy="${cy - 44}" rx="44" ry="30" fill="${WHITE}" opacity="0.28" transform="rotate(-24 ${cx - 36} ${cy - 44})"/>
    <path d="M${cx - 92} ${cy + 62} A118 118 0 0 0 ${cx + 96} ${cy + 48}" fill="none" stroke="${WHITE}" stroke-opacity="0.24" stroke-width="4" stroke-linecap="round"/>
    ${dots}
    <g stroke="${WHITE}" stroke-opacity="0.3" stroke-width="2">
      <path d="M160 220h30M175 205v30"/><path d="M810 930h30M825 915v30"/>
    </g>`;
}

function drawLayers(p, rnd) {
  const planes = [0, 1, 2, 3].map((i) => {
    const scale = 1 - i * 0.08;
    const y = 300 + i * 165;
    const fill = i === 1 ? 'url(#main)' : hex(p.primary);
    return `<g transform="translate(500 ${y}) scale(${r2(scale)})">
        <path d="M0 -150 L300 0 L0 150 L-300 0 Z" fill="${fill}" opacity="${0.92 - i * 0.14}" stroke="${WHITE}" stroke-opacity="0.22" stroke-width="2"/>
        <path d="M-300 0 L0 150 L300 0" fill="none" stroke="${WHITE}" stroke-opacity="0.12" stroke-width="2"/>
      </g>`;
  }).join('');
  const chips = [0, 1, 2].map((i) => {
    const x = between(rnd, 150, 760);
    const y = between(rnd, 180, 980);
    return `<rect x="${r2(x)}" y="${r2(y)}" width="54" height="54" rx="14" fill="${hex(i === 1 ? p.hot : p.soft)}" opacity="${i === 1 ? 0.9 : 0.55}" transform="rotate(${r2(between(rnd, -20, 20))} ${r2(x + 27)} ${r2(y + 27)})"/>`;
  }).join('');
  return `<line x1="500" y1="180" x2="500" y2="1040" stroke="${WHITE}" stroke-opacity="0.2" stroke-dasharray="5 12"/>
    ${planes}${chips}`;
}

function drawWave(p, rnd) {
  const waves = [0, 1, 2, 3].map((i) => {
    const base = 430 + i * 150;
    const a = between(rnd, 60, 130);
    const b = between(rnd, 60, 130);
    const d = `M-60 ${r2(base + a)} C 220 ${r2(base - a)}, 380 ${r2(base + b)}, 620 ${r2(base - b * 0.4)} S 900 ${r2(base + a * 0.8)}, 1060 ${r2(base - b * 0.3)} L1060 1260 L-60 1260 Z`;
    const strokeD = d.replace(/ L1060 1260 L-60 1260 Z$/, '');
    return `<path d="${d}" fill="${i === 2 ? 'url(#main)' : hex(p.primary)}" opacity="${0.4 - i * 0.05}"/>
      <path d="${strokeD}" fill="none" stroke="${i === 1 ? hex(p.hot) : hex(p.soft)}" stroke-opacity="${i === 1 ? 0.8 : 0.35}" stroke-width="${i === 1 ? 4 : 2}"/>`;
  }).join('');
  return `${waves}
    <circle cx="770" cy="300" r="74" fill="${hex(p.glow)}" opacity="0.85"/>
    <circle cx="770" cy="300" r="118" fill="none" stroke="${WHITE}" stroke-opacity="0.2" stroke-width="2"/>
    <circle cx="770" cy="300" r="162" fill="none" stroke="${WHITE}" stroke-opacity="0.1" stroke-dasharray="4 10"/>`;
}

function drawGrid(p, rnd) {
  const cells = [];
  for (let row = 0; row < 9; row += 1) {
    for (let col = 0; col < 7; col += 1) {
      const x = 150 + col * 100;
      const y = 240 + row * 100;
      const roll = rnd();
      const hot = roll > 0.86;
      cells.push(`<rect x="${x}" y="${y}" width="72" height="72" rx="16" fill="${hot ? hex(p.hot) : hex(p.primary)}" opacity="${hot ? 0.9 : r2(0.14 + roll * 0.22)}"/>`);
    }
  }
  return `${cells.join('')}
    <rect x="450" y="240" width="100" height="872" rx="22" fill="${WHITE}" opacity="0.06"/>
    <circle cx="700" cy="700" r="210" fill="none" stroke="${hex(p.glow)}" stroke-opacity="0.5" stroke-width="4"/>
    <circle cx="700" cy="700" r="140" fill="url(#halo)" opacity="0.55"/>
    <path d="M120 1100 L880 300" stroke="${hex(p.hot)}" stroke-opacity="0.45" stroke-width="3" stroke-dasharray="8 14"/>`;
}

function drawCompass(p, rnd) {
  const cx = 500;
  const cy = 600;
  const ticks = [];
  for (let i = 0; i < 36; i += 1) {
    const angle = (i * 10 * Math.PI) / 180;
    const inner = i % 3 === 0 ? 322 : 338;
    ticks.push(`<line x1="${r2(cx + Math.cos(angle) * inner)}" y1="${r2(cy + Math.sin(angle) * inner)}" x2="${r2(cx + Math.cos(angle) * 362)}" y2="${r2(cy + Math.sin(angle) * 362)}" stroke="${WHITE}" stroke-opacity="${i % 3 === 0 ? 0.5 : 0.22}" stroke-width="${i % 3 === 0 ? 3 : 2}"/>`);
  }
  const angle = between(rnd, -0.9, 0.9);
  const tipX = r2(cx + Math.sin(angle) * 265);
  const tipY = r2(cy - Math.cos(angle) * 265);
  const tailX = r2(cx - Math.sin(angle) * 120);
  const tailY = r2(cy + Math.cos(angle) * 120);
  const sideX = r2(cx + Math.cos(angle) * 46);
  const sideY = r2(cy + Math.sin(angle) * 46);
  return `<circle cx="${cx}" cy="${cy}" r="362" fill="none" stroke="${WHITE}" stroke-opacity="0.18" stroke-width="2"/>
    ${ticks.join('')}
    <circle cx="${cx}" cy="${cy}" r="250" fill="none" stroke="${hex(p.glow)}" stroke-opacity="0.32" stroke-width="2" stroke-dasharray="8 14"/>
    <circle cx="${cx}" cy="${cy}" r="160" fill="url(#halo)" opacity="0.62"/>
    <circle cx="${cx}" cy="${cy}" r="84" fill="none" stroke="${WHITE}" stroke-opacity="0.35" stroke-width="3"/>
    <polygon points="${tipX},${tipY} ${sideX},${sideY} ${tailX},${tailY}" fill="url(#main)"/>
    <polygon points="${tipX},${tipY} ${r2(cx - Math.cos(angle) * 46)},${r2(cy - Math.sin(angle) * 46)} ${tailX},${tailY}" fill="${hex(p.hot)}" opacity="0.92"/>
    <circle cx="${cx}" cy="${cy}" r="26" fill="${hex(p.hot)}"/>
    <circle cx="${cx}" cy="${cy}" r="10" fill="${hex(p.deepA)}"/>`;
}

function flowCard(x, y, p, filled, rnd) {
  const w = 300;
  const h = 138;
  const fill = filled ? 'url(#main)' : WHITE;
  const opacity = filled ? 0.92 : 0.07;
  return `<g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="26" fill="${fill}" opacity="${opacity}" stroke="${WHITE}" stroke-opacity="0.24" stroke-width="2"/>
    <circle cx="${x + 46}" cy="${y + 46}" r="20" fill="${filled ? hex(p.deepB) : hex(p.hot)}" opacity="0.9"/>
    <rect x="${x + 84}" y="${y + 32}" width="${r2(between(rnd, 110, 170))}" height="12" rx="6" fill="${WHITE}" opacity="${filled ? 0.85 : 0.5}"/>
    <rect x="${x + 84}" y="${y + 56}" width="${r2(between(rnd, 70, 120))}" height="10" rx="5" fill="${WHITE}" opacity="${filled ? 0.6 : 0.28}"/>
    <rect x="${x + 34}" y="${y + 94}" width="${r2(between(rnd, 120, 210))}" height="8" rx="4" fill="${WHITE}" opacity="${filled ? 0.45 : 0.2}"/>
  </g>`;
}

function drawFlow(p, rnd) {
  const boxes = [
    { x: 120, y: 270 },
    { x: 580, y: 350 },
    { x: 160, y: 590 },
    { x: 545, y: 800 }
  ];
  const connectors = `<path d="M420 340 H520 Q560 340 580 372" fill="none" stroke="${hex(p.hot)}" stroke-opacity="0.75" stroke-width="4" stroke-linecap="round"/>
    <path d="M580 500 V540 Q580 570 520 590 H460" fill="none" stroke="${hex(p.hot)}" stroke-opacity="0.75" stroke-width="4" stroke-linecap="round"/>
    <path d="M460 660 V740 Q460 790 520 815 H545" fill="none" stroke="${hex(p.hot)}" stroke-opacity="0.75" stroke-width="4" stroke-linecap="round"/>
    <circle cx="420" cy="340" r="9" fill="${hex(p.hot)}"/>
    <circle cx="460" cy="590" r="9" fill="${hex(p.hot)}"/>
    <circle cx="545" cy="815" r="12" fill="${hex(p.hot)}"/>
    <circle cx="545" cy="815" r="26" fill="none" stroke="${hex(p.hot)}" stroke-opacity="0.4" stroke-width="3"/>`;
  const cards = boxes.map((box, index) => flowCard(box.x, box.y, p, index === 1 || index === 3, rnd)).join('');
  return `${connectors}${cards}`;
}

function drawSpark(p, rnd) {
  const cx = 500;
  const cy = 600;
  const rays = [];
  for (let i = 0; i < 28; i += 1) {
    const angle = (i / 28) * Math.PI * 2;
    const inner = 150;
    const outer = i % 2 === 0 ? between(rnd, 260, 380) : between(rnd, 210, 290);
    const stroke = i % 4 === 0 ? hex(p.hot) : WHITE;
    const opacity = i % 4 === 0 ? 0.8 : 0.22;
    rays.push(`<line x1="${r2(cx + Math.cos(angle) * inner)}" y1="${r2(cy + Math.sin(angle) * inner)}" x2="${r2(cx + Math.cos(angle) * outer)}" y2="${r2(cy + Math.sin(angle) * outer)}" stroke="${stroke}" stroke-opacity="${opacity}" stroke-width="${i % 4 === 0 ? 4 : 2}" stroke-linecap="round"/>`);
  }
  const starPoints = [];
  for (let i = 0; i < 16; i += 1) {
    const angle = (i / 16) * Math.PI * 2 - Math.PI / 2;
    const radius = i % 2 === 0 ? 190 : 112;
    starPoints.push(`${r2(cx + Math.cos(angle) * radius)},${r2(cy + Math.sin(angle) * radius)}`);
  }
  const satellites = [0, 1, 2, 3, 4].map(() => {
    const angle = between(rnd, 0, Math.PI * 2);
    const radius = between(rnd, 330, 430);
    return `<circle cx="${r2(cx + Math.cos(angle) * radius)}" cy="${r2(cy + Math.sin(angle) * radius)}" r="${r2(between(rnd, 6, 14))}" fill="${hex(p.soft)}" opacity="0.6"/>`;
  }).join('');
  return `<circle cx="${cx}" cy="${cy}" r="360" fill="url(#halo)" opacity="0.72"/>
    <circle cx="${cx}" cy="${cy}" r="330" fill="none" stroke="${WHITE}" stroke-opacity="0.16" stroke-width="2" stroke-dasharray="6 14"/>
    ${rays.join('')}
    <polygon points="${starPoints.join(' ')}" fill="url(#main)" opacity="0.88"/>
    <circle cx="${cx}" cy="${cy}" r="66" fill="${hex(p.hot)}"/>
    <circle cx="${cx - 18}" cy="${cy - 20}" r="18" fill="${WHITE}" opacity="0.4"/>
    ${satellites}`;
}

function drawHorizon(p, rnd) {
  const sunX = between(rnd, 420, 580);
  const horizonY = 820;
  return `<clipPath id="sky"><rect x="0" y="0" width="${CANVAS_W}" height="${horizonY}"/></clipPath>
    <g clip-path="url(#sky)">
      <circle cx="${r2(sunX)}" cy="${horizonY}" r="300" fill="url(#main)"/>
      <circle cx="${r2(sunX)}" cy="${horizonY}" r="360" fill="none" stroke="${hex(p.hot)}" stroke-opacity="0.45" stroke-width="3"/>
      <circle cx="${r2(sunX)}" cy="${horizonY}" r="420" fill="none" stroke="${WHITE}" stroke-opacity="0.18" stroke-width="2" stroke-dasharray="8 16"/>
      <g stroke="${hex(p.glow)}" stroke-opacity="0.55" stroke-width="3" stroke-linecap="round">
        <line x1="${r2(sunX)}" y1="360" x2="${r2(sunX)}" y2="250"/>
        <line x1="${r2(sunX - 200)}" y1="440" x2="${r2(sunX - 270)}" y2="360"/>
        <line x1="${r2(sunX + 200)}" y1="440" x2="${r2(sunX + 270)}" y2="360"/>
      </g>
      <g fill="${WHITE}" opacity="0.5">
        <circle cx="230" cy="280" r="3"/><circle cx="760" cy="250" r="4"/><circle cx="840" cy="420" r="2.5"/><circle cx="170" cy="520" r="2.5"/>
      </g>
    </g>
    <path d="M0 ${horizonY} H1000" stroke="${WHITE}" stroke-opacity="0.35" stroke-width="2"/>
    <path d="M0 ${horizonY + 60} C 220 ${horizonY - 20}, 420 ${horizonY + 120}, 640 ${horizonY + 40} S 900 ${horizonY - 20}, 1000 ${horizonY + 60} V1200 H0 Z" fill="${hex(p.primary)}" opacity="0.42"/>
    <path d="M0 ${horizonY + 150} C 260 ${horizonY + 60}, 520 ${horizonY + 200}, 760 ${horizonY + 120} S 940 ${horizonY + 90}, 1000 ${horizonY + 130} V1200 H0 Z" fill="${hex(p.deepC)}" opacity="0.55"/>
    <g stroke="${hex(p.hot)}" stroke-opacity="0.5" stroke-width="4" stroke-linecap="round">
      <line x1="${r2(sunX - 110)}" y1="${horizonY + 90}" x2="${r2(sunX + 110)}" y2="${horizonY + 90}"/>
      <line x1="${r2(sunX - 70)}" y1="${horizonY + 130}" x2="${r2(sunX + 70)}" y2="${horizonY + 130}"/>
      <line x1="${r2(sunX - 32)}" y1="${horizonY + 170}" x2="${r2(sunX + 32)}" y2="${horizonY + 170}"/>
    </g>`;
}

const DRAWERS = {
  network: drawNetwork,
  growth: drawGrowth,
  orbit: drawOrbit,
  layers: drawLayers,
  wave: drawWave,
  grid: drawGrid,
  compass: drawCompass,
  flow: drawFlow,
  spark: drawSpark,
  horizon: drawHorizon
};

function buildVisualSvg({ theme, motif, seed }) {
  const motifId = normalizeMotif(motif) || 'spark';
  const rnd = seededRandom(seed);
  const palette = buildPalette(theme);
  const drawer = DRAWERS[motifId];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CANVAS_W} ${CANVAS_H}" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" role="img" aria-label="${motifLabel(motifId)}">
    ${svgDefs(palette)}
    ${backgroundLayer(palette, rnd)}
    <g>${drawer(palette, rnd)}</g>
    ${frameLayer(palette)}
    ${accentDots(palette, rnd)}
  </svg>`;
}

function buildVisualHtml({ theme, page, index = 0, motif, seed }) {
  const chosen = normalizeMotif(motif) || selectMotif(page, index);
  const svgSeed = seed || `${(page && page.title) || ''}|${index}|${chosen}`;
  const svg = buildVisualSvg({ theme, motif: chosen, seed: svgSeed });
  return {
    motif: chosen,
    html: `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8"><style>
html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:${hex(mixColors(theme.secondary, DEEPEST, 0.6))};}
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
  normalizeMotif,
  selectMotif,
  motifLabel,
  describeMotifGuides,
  buildVisualSvg,
  buildVisualHtml
};
