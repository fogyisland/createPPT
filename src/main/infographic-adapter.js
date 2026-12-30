// Offline AntV Infographic (@antv/infographic/ssr, MIT) adapter. Renders
// declarative infographic DSL strings to SVG in Node without a browser,
// strips remote font stylesheets so offline/airgapped runs never stall, and
// injects the active deck palette + light/dark/sketch theme settings.
const { log } = require('./log');
const MAX_CACHE = 48;
const cache = globalThis.__createPptInfographicCache || (globalThis.__createPptInfographicCache = new Map());

function cleanDsl(dsl) {
  return String(dsl ?? '').replace(/\r\n/g, '\n').trim().slice(0, 6000);
}

function hex(color) {
  return `#${String(color || '0288D1').replace(/^#/, '')}`;
}

function buildThemedDsl(dsl, theme, diagramStyle) {
  const raw = cleanDsl(dsl);
  if (!raw) return '';
  if (/^\s*theme\b/m.test(raw)) return raw;
  const font = diagramStyle === 'sketch' ? 'KaiTi' : ((theme && theme.font) || 'Microsoft YaHei');
  const palette = [
    hex(theme && theme.primary),
    hex(theme && (theme.accentOnLight || theme.accent || theme.primary)),
    hex(theme && (theme.secondary || theme.primary))
  ].join(' ');
  const lines = [
    raw,
    'theme',
    `  colorBg ${hex(theme && theme.bg)}`,
    `  colorPrimary ${hex(theme && theme.primary)}`,
    `  palette ${palette}`,
    '  base',
    '    text',
    `      font-family ${font}`
  ];
  if (diagramStyle === 'sketch') {
    lines.push('  stylize rough');
  }
  return lines.join('\n');
}

function stripRemoteRefs(svg) {
  return String(svg || '')
    .replace(/<\?xml-stylesheet[^>]*https?:\/\/[^?]*\?>\s*/gi, '')
    .replace(/@import\s+url\([^)]*https?:\/\/[^)]*\)\s*;?/gi, '');
}

function cacheKey(dsl, theme, diagramStyle) {
  return `${cleanDsl(dsl)}|${theme && theme.primary}|${theme && theme.bg}|${diagramStyle || 'clean'}`;
}

async function renderInfographicSvg(dsl, theme, diagramStyle = 'clean') {
  const key = cacheKey(dsl, theme, diagramStyle);
  if (!cleanDsl(dsl)) return '';
  if (cache.has(key)) return cache.get(key);
  const { renderToString } = require('@antv/infographic/ssr');
  const themed = buildThemedDsl(dsl, theme, diagramStyle);
  const rawSvg = await renderToString(themed);
  const svg = stripRemoteRefs(rawSvg);
  if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
  cache.set(key, svg);
  return svg;
}

function getCachedInfographicSvg(dsl, theme, diagramStyle = 'clean') {
  return cache.get(cacheKey(dsl, theme, diagramStyle)) || '';
}

async function preloadInfographics(content, theme, diagramStyle = 'clean') {
  const outline = Array.isArray(content && content.outline) ? content.outline : [];
  const tasks = [];
  for (const page of outline) {
    const diag = page && page.diagram;
    const dsl = (diag && diag.kind === 'infographic' && (diag.syntax || diag.code || diag.dsl))
      || (page && page.infographic);
    if (dsl && !getCachedInfographicSvg(dsl, theme, diagramStyle)) {
      // A template the package cannot draw (or a malformed DSL) falls back to
      // the plain layout, but the reason has to be visible: the model was
      // told this template exists, so a silent blank would be a silent lie.
      tasks.push(renderInfographicSvg(dsl, theme, diagramStyle).catch((err) => {
        log.warn('信息图渲染失败，该页退回普通版式:', err.message || err);
        return '';
      }));
    }
  }
  if (tasks.length) await Promise.all(tasks);
}

module.exports = {
  getCachedInfographicSvg,
  preloadInfographics,
};
