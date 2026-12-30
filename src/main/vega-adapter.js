// Vega-Lite adapter: the chart long tail.
//
// The native PptxGenJS charts (bar, line, pie and the ring) stay editable in
// PowerPoint. This covers the kinds a business deck needs but that have no
// native equivalent - treemap, heatmap, waterfall, box plot, dumbbell, stacked
// area, radar - by compiling a Vega-Lite spec to SVG.
//
// The output is a raster image (the offscreen Chromium rasterises it like every
// other illustration), so a Vega chart is not editable in PowerPoint. That is
// the price of the long tail.
//
// Vega-Lite and Vega are ESM-only and are therefore loaded with a dynamic
// import; both declare Node 18 compatibility.
const { log } = require('./log');

const MAX_CACHE = 32;
const cache = globalThis.__createPptVegaCache || (globalThis.__createPptVegaCache = new Map());

let modulesPromise = null;

// The Vega modules are ESM-only, so they are imported once and kept.
function loadVega() {
  if (!modulesPromise) {
    modulesPromise = Promise.all([import('vega-lite'), import('vega')])
      .then(([lite, vega]) => ({ lite: lite.default || lite, vega: vega.default || vega }))
      .catch((err) => {
        modulesPromise = null;
        throw err;
      });
  }
  return modulesPromise;
}

function themeConfig(theme) {
  const primary = (theme && theme.primary) || '#0288D1';
  const secondary = (theme && theme.secondary) || '#01579B';
  const accent = (theme && theme.accentOnLight) || '#73DAE7';
  const surface = (theme && theme.surface) || '#FFFFFF';
  const ink = (theme && theme.ink) || '#0F172A';
  const muted = (theme && theme.muted) || '#64748B';
  return {
    font: (theme && theme.font) || 'Microsoft YaHei',
    background: surface,
    color: [primary, secondary, accent, muted],
    // The theme's own colours win over Vega's default palette.
    range: { category: [primary, secondary, accent, muted], ordinal: [primary, secondary, accent] },
    // A mark without its own colour takes the theme's primary.
    mark: { color: primary, opacity: 0.92 },
    view: { stroke: null },
    axis: { labelColor: ink, titleColor: ink, gridColor: muted, domainColor: muted },
    legend: { labelColor: ink, titleColor: ink },
    title: { color: ink }
  };
}

// Merges the deck theme into the spec the model wrote. The model's own
// encoding is kept; only the global look is themed.
function applyTheme(spec, theme) {
  const base = spec && typeof spec === 'object' ? spec : {};
  const config = { ...(base.config || {}), ...themeConfig(theme) };
  return { ...base, config };
}

function cacheKey(spec, theme) {
  return `${JSON.stringify(spec)}|${(theme && theme.primary) || ''}|${(theme && theme.surface) || ''}`;
}

// Compiles a Vega-Lite spec to an SVG string. A spec the compiler rejects
// throws, and the caller falls back to the normal layout.
async function renderVegaSvg(spec, theme, { width = 1200, height = 675 } = {}) {
  if (!spec || typeof spec !== 'object') throw new Error('Vega 图表缺少 spec');
  const key = cacheKey(spec, theme);
  if (cache.has(key)) return cache.get(key);
  const { lite, vega } = await loadVega();
  const themed = applyTheme(spec, theme);
  const compiled = lite.compile(themed);
  const view = new vega.View(vega.parse(compiled.spec), { renderer: 'none' });
  await view.initialize();
  const svg = await view.toSVG(width, height);
  await view.finalize();
  if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
  cache.set(key, svg);
  return svg;
}

function getCachedVegaSvg(spec, theme) {
  if (!spec || typeof spec !== 'object') return '';
  return cache.get(cacheKey(spec, theme)) || '';
}

// Renders every Vega chart of an outline so the preview and the export do not
// have to wait for the compiler.
async function preloadVegaCharts(content, theme) {
  const outline = Array.isArray(content && content.outline) ? content.outline : [];
  const tasks = [];
  for (const page of outline) {
    const diag = page && page.diagram;
    const spec = diag && diag.kind === 'vega' ? diag.spec : null;
    if (!spec || getCachedVegaSvg(spec, theme)) continue;
    tasks.push(renderVegaSvg(spec, theme).catch((err) => {
      log.warn('Vega 图表渲染失败，该页退回普通版式:', err.message || err);
      return '';
    }));
  }
  if (tasks.length) await Promise.all(tasks);
}

module.exports = {
  renderVegaSvg,
  getCachedVegaSvg,
  preloadVegaCharts
};
