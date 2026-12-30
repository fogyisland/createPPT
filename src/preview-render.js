// Renderer-process painters for the live 16:9 slide preview. Every value comes
// from the descriptor built in main/slide-preview.js; nothing here re-implements
// layout selection or parses slide content, so the preview and the exported
// PPTX always share the same decisions. All user-visible text goes through the
// label set carried on the model theme (Chinese / English).
(function () {
  const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const FALLBACK_LABELS = {
    tocTitle: '目录',
    tocEmpty: '暂无目录内容',
    tocFallback: '第 {n} 部分',
    summaryLabel: '内容主旨',
    chartUnit: '单位：{unit}',
    chartDefaultUnit: '数值',
    insightKicker: 'KEY INSIGHT',
    insightMax: '{label} · 最高',
    insightAverage: '平均值',
    insightLowest: '最低值',
    insightFoot: '极差 {range} · 共 {count} 项',
    closingTitle: 'Thanks',
    closingSubtitle: '感谢聆听，欢迎交流与提问',
    untitled: '（未填写标题）',
    emptyContent: '（本页暂无正文内容）',
    imagePending: '尚未生成配图',
    pieShareLabel: '占比',
    compareBefore: '痛点 · 现状',
    compareAfter: '方案 · 收益'
  };

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (ch) => ESC_MAP[ch]);
  }

  function hex(value, fallback = '000000') {
    return `#${String(value || fallback).replace(/^#/, '')}`;
  }

  function pad2(value) {
    const n = Number(value) || 0;
    return String(n).padStart(2, '0');
  }

  function pointHtml(parts, fallbackText) {
    if (parts && parts.hasPrefix) {
      return `<b class="sp-point-prefix">${esc(parts.prefix + parts.separator)}</b>${esc(parts.detail)}`;
    }
    return esc(fallbackText || (parts && parts.detail) || '');
  }

  function fmtNumber(value) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return '';
    const rounded = Math.round(numeric * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  }

  function fmtValue(value, unit) {
    const text = fmtNumber(value);
    return text === '' ? '' : `${text}${unit || ''}`;
  }

  function fmt(template, vars) {
    const map = vars || {};
    return String(template || '').replace(/\{(\w+)\}/g, (match, key) =>
      map[key] === undefined || map[key] === null ? '' : String(map[key]));
  }

  function labelsOf(t) {
    return Object.assign({}, FALLBACK_LABELS, (t && t.labels) || {});
  }

  function fontStyle(t, numeric) {
    const face = numeric ? (t && (t.numFont || t.font)) : (t && t.font);
    return face ? `font-family:'${esc(face)}',sans-serif;` : '';
  }

  function foot(t, d, isDark) {
    const color = isDark ? hex(t.onPrimary, 'FFFFFF') : hex(t.muted, '6B7280');
    const lineColor = isDark ? 'rgba(255,255,255,0.4)' : hex(t.line, 'E2E7ED');
    return `<div class="sp-footer" style="color:${color};border-top-color:${lineColor}">` +
      `<span>${esc(d.deckTitle)}</span>` +
      `<span class="sp-footer-num">${pad2(d.pageNum)} / ${pad2(d.total)}</span></div>`;
  }

  function summaryBox(t, d, extraClass = '') {
    const L = labelsOf(t);
    const summary = String(d.summary || '').trim();
    if (!summary) return '';
    return `<div class="sp-summary${extraClass}" style="background:${hex(t.surfaceAlt)};border-color:${hex(t.line)};border-left-color:${hex(t.primary)}">` +
      `<span class="sp-summary-label" style="color:${hex(t.primaryText)};border-right-color:${hex(t.line)}">${esc(L.summaryLabel)}</span>` +
      `<span class="sp-summary-text" style="color:${hex(t.ink)}">${esc(summary)}</span></div>`;
  }

  function darkSummary(t, text, extraClass = '') {
    if (!text) return '';
    return `<div class="sp-summary sp-summary-dark${extraClass}" style="background:rgba(255,255,255,0.14);border-left-color:${hex(t.accentOnPrimary)}">` +
      `<span class="sp-summary-text" style="color:${hex(t.onPrimary)}">${esc(text)}</span></div>`;
  }

  function head(t, d) {
    const L = labelsOf(t);
    const rule = `<div class="sp-rule"><span style="background:${hex(t.primary)}"></span>` +
      `<i style="background:${hex(t.line, 'E2E7ED')}"></i></div>`;
    return `<div class="sp-head">` +
      `<div class="sp-eyebrow" style="color:${hex(t.muted, '6B7280')}">` +
      `<span class="sp-eyebrow-mark" style="background:${hex(t.primary)}"></span>${esc(d.deckTitle)}</div>` +
      `<div class="sp-title" style="color:${hex(t.ink)}">${esc(d.title || L.untitled)}</div>` +
      `${String(d.summary || '').trim() ? summaryBox(t, d) : rule}</div>`;
  }

  function lightShell(t, d, body) {
    const hasSummary = Boolean(String(d.summary || '').trim());
    return `<div class="sp${hasSummary ? ' sp-has-summary' : ''}" style="background:${hex(t.bg, 'FFFFFF')};color:${hex(t.ink)};${fontStyle(t)}">` +
      `${head(t, d)}<div class="sp-body">${body}</div>${foot(t, d, false)}</div>`;
  }

  function renderCoverBleed(d, t) {
    return `<div class="sp sp-dark sp-cover sp-cover-bleed" style="background:${hex(t.primary)};${fontStyle(t)}">` +
      `<span class="sp-cover-blob-a" style="background:${hex(t.accentOnPrimary)}"></span>` +
      `<span class="sp-cover-blob-b" style="background:${hex(t.secondary)}"></span>` +
      `<span class="sp-cover-blob-c" style="background:${hex(t.accentOnPrimary)}"></span>` +
      `<div class="sp-cover-copy">` +
      `<span class="sp-bar" style="background:${hex(t.accentOnPrimary)}"></span>` +
      `<div class="sp-kicker" style="color:${hex(t.accentOnPrimary)}">PRESENTATION</div>` +
      `<div class="sp-cover-title" style="color:${hex(t.onPrimary)}">${esc(d.title)}</div>` +
      `<div class="sp-cover-sub" style="color:${hex(t.onPrimary)}">${esc(d.subtitle)}</div></div>` +
      `<div class="sp-cover-meta" style="color:${hex(t.onPrimary)}">${esc(d.meta)}</div></div>`;
  }

  function renderCoverBand(d, t) {
    return `<div class="sp sp-cover sp-cover-band" style="background:${hex(t.bg, 'FFFFFF')};${fontStyle(t)}">` +
      `<span class="sp-cover-band-e1" style="background:${hex(t.secondary)}"></span>` +
      `<span class="sp-cover-band-e2" style="background:${hex(t.accentOnLight)}"></span>` +
      `<div class="sp-cover-copy">` +
      `<span class="sp-bar" style="background:${hex(t.accentOnLight)}"></span>` +
      `<div class="sp-kicker" style="color:${hex(t.primaryText)}">PRESENTATION</div>` +
      `<div class="sp-cover-title" style="color:${hex(t.ink)}">${esc(d.title)}</div>` +
      `<div class="sp-cover-sub" style="color:${hex(t.muted)}">${esc(d.subtitle)}</div></div>` +
      `<span class="sp-cover-band-bar" style="background:${hex(t.primary)}"></span>` +
      `<span class="sp-cover-band-rule" style="background:${hex(t.accentOnPrimary)}"></span>` +
      `<div class="sp-cover-meta sp-cover-band-meta" style="color:${hex(t.onPrimary)}">${esc(d.meta)}</div></div>`;
  }

  function renderCover(d, t, img) {
    if (!img && d.variant === 'bleed') return renderCoverBleed(d, t);
    if (!img && d.variant === 'band') return renderCoverBand(d, t);
    const art = img
      ? `<img src="${esc(img)}" alt=""><span class="sp-cover-tint" style="background:${hex(t.primary)}"></span>`
      : `<span class="sp-cover-c1" style="background:${hex(t.secondary)}"></span>` +
        `<span class="sp-cover-c2" style="background:${hex(t.secondary)}"></span>` +
        `<span class="sp-cover-c3" style="background:${hex(t.accentOnPrimary)}"></span>` +
        `<span class="sp-cover-c4" style="background:${hex(t.primary)}"></span>`;
    return `<div class="sp sp-dark sp-cover" style="background:${hex(t.primary)};${fontStyle(t)}">` +
      `<div class="sp-cover-copy">` +
      `<span class="sp-bar" style="background:${hex(t.accentOnPrimary)}"></span>` +
      `<div class="sp-kicker" style="color:${hex(t.accentOnPrimary)}">PRESENTATION</div>` +
      `<div class="sp-cover-title" style="color:${hex(t.onPrimary)}">${esc(d.title)}</div>` +
      `<div class="sp-cover-sub" style="color:${hex(t.accentOnPrimary)}">${esc(d.subtitle)}</div></div>` +
      `<div class="sp-cover-meta" style="color:${hex(t.onPrimary)}">${esc(d.meta)}</div>` +
      `<div class="sp-cover-panel" style="background:${hex(t.primary)}">${art}` +
      `<span class="sp-cover-line" style="background:${hex(t.accentOnPrimary)}"></span></div>` +
      `<span class="sp-cover-edge" style="background:${hex(t.accentOnLight)}"></span></div>`;
  }

  function renderToc(d, t) {
    const L = labelsOf(t);
    const items = (d.items || []).slice(0, 8);
    const cols = items.length <= 3 ? 1 : 2;
    const dense = items.length >= 5 ? ' is-dense' : '';
    const cards = items.length === 0
      ? `<div class="sp-toc-empty" style="color:${hex(t.muted)}">${esc(L.tocEmpty)}</div>`
      : items.map((item) => `<div class="sp-toc-card${dense}" style="background:${hex(t.surfaceAlt)};border-color:${hex(t.line)}">` +
        `<div class="sp-toc-num" style="color:${hex(t.primaryText)}">${pad2(item.index)}</div>` +
        `<span class="sp-toc-rule" style="background:${hex(t.primary)}"></span>` +
        `<div class="sp-toc-text" style="color:${hex(t.ink)}">${esc(item.title)}</div></div>`).join('');
    return `<div class="sp sp-toc" style="background:${hex(t.bg, 'FFFFFF')};${fontStyle(t)}">` +
      `<div class="sp-toc-side" style="background:${hex(t.primary)}">` +
      `<span class="sp-toc-ring" style="border-color:${hex(t.accentOnPrimary)}"></span>` +
      `<span class="sp-toc-blob" style="background:${hex(t.secondary)}"></span>` +
      `<div class="sp-toc-side-copy"><span class="sp-bar" style="background:${hex(t.accentOnPrimary)}"></span>` +
      `<div class="sp-toc-title" style="color:${hex(t.onPrimary)}">${esc(L.tocTitle)}</div>` +
      `<div class="sp-toc-en" style="color:${hex(t.onPrimary)}">CONTENTS</div></div>` +
      `<div class="sp-toc-page" style="color:${hex(t.onPrimary)}">${pad2(d.pageNum)} / ${pad2(d.total)}</div></div>` +
      `<div class="sp-toc-list" style="grid-template-columns:repeat(${cols},minmax(0,1fr))">${cards}</div></div>`;
  }

  function renderSection(d, t) {
    const number = pad2(d.sectionNumber || 1);
    const summary = String(d.summary || '').trim();
    const detail = summary ? (d.items || []).slice(0, 2).join('  ·  ') : '';
    const summaryHtml = darkSummary(t, summary, ' sp-section-summary');
    const subHtml = summary
      ? (detail ? `<div class="sp-section-sub sp-section-sub-light" style="color:${hex(t.onPrimary)}">${esc(detail)}</div>` : '')
      : (d.subtitle ? `<div class="sp-section-sub" style="color:${hex(t.accentOnPrimary)}">${esc(d.subtitle)}</div>` : '');
    return `<div class="sp sp-dark sp-section" style="background:${hex(t.primary)};${fontStyle(t)}">` +
      `<div class="sp-section-num" style="color:${hex(t.accentOnPrimary)}">${number}</div>` +
      `<span class="sp-section-blob" style="background:${hex(t.secondary)}"></span>` +
      `<span class="sp-bar" style="background:${hex(t.accentOnPrimary)}"></span>` +
      `<div class="sp-kicker" style="color:${hex(t.accentOnPrimary)}">SECTION ${number}</div>` +
      `<div class="sp-section-title" style="color:${hex(t.onPrimary)}">${esc(d.title)}</div>` +
      `${summaryHtml}${subHtml}${foot(t, d, true)}</div>`;
  }

  function statementSize(text) {
    if (text.length > 62) return '2cqw';
    if (text.length > 42) return '2.3cqw';
    if (text.length > 30) return '2.6cqw';
    if (text.length > 18) return '2.9cqw';
    return '3.3cqw';
  }

  function renderStatement(d, t) {
    const text = (d.items && d.items[0]) || d.title || '';
    const summary = String(d.summary || '').trim();
    const summaryHtml = summary ? darkSummary(t, summary, ' sp-st-summary') : '';
    return `<div class="sp sp-dark sp-statement${summary ? ' sp-has-summary' : ''}" style="background:${hex(t.primary)};${fontStyle(t)}">` +
      `<span class="sp-st-circle sp-st-circle-a" style="background:${hex(t.accentOnPrimary)}"></span>` +
      `<span class="sp-st-circle sp-st-circle-b" style="background:${hex(t.accentOnPrimary)}"></span>` +
      `<span class="sp-st-mark" style="background:${hex(t.accentOnPrimary)}"></span>` +
      `<div class="sp-st-title" style="color:${hex(t.onPrimary)}">${esc(d.title)}</div>` +
      `<div class="sp-st-quote" style="color:${hex(t.accentOnPrimary)}">“</div>` +
      `<div class="sp-st-text" style="color:${hex(t.onPrimary)};font-size:${statementSize(text)}">${esc(text)}</div>` +
      `<span class="sp-st-line" style="background:${hex(t.accentOnPrimary)}"></span>` +
      `${summaryHtml}${foot(t, d, true)}</div>`;
  }

  function renderClosing(d, t) {
    return `<div class="sp sp-dark sp-closing" style="background:${hex(t.primary)};${fontStyle(t)}">` +
      `<span class="sp-closing-blob" style="background:${hex(t.accentOnPrimary)}"></span>` +
      `<span class="sp-closing-ring" style="border-color:${hex(t.accentOnPrimary)}"></span>` +
      `<span class="sp-bar" style="background:${hex(t.accentOnPrimary)}"></span>` +
      `<div class="sp-kicker" style="color:${hex(t.accentOnPrimary)}">THANK YOU</div>` +
      `<div class="sp-closing-title" style="color:${hex(t.onPrimary)}">${esc(d.title)}</div>` +
      `<div class="sp-closing-sub" style="color:${hex(t.onPrimary)}">${esc(d.subtitle)}</div>` +
      `${foot(t, d, true)}</div>`;
  }

  function renderImageLayout(d, t, img) {
    const L = labelsOf(t);
    const items = (d.items || []).slice(0, 6);
    const points = d.points || [];
    const rows = items.length === 0
      ? `<div class="sp-empty" style="color:${hex(t.muted)}">${esc(L.emptyContent)}</div>`
      : items.map((text, i) => `<div class="sp-list-row" style="border-color:${hex(t.line)}">` +
          `<span class="sp-list-bar" style="background:${hex(i === 0 ? t.primary : t.line)}"></span>` +
          `<span class="sp-list-num" style="color:${hex(i === 0 ? t.primaryText : t.muted)}">${pad2(i + 1)}</span>` +
          `<span class="sp-list-text" style="color:${hex(t.ink)}">${pointHtml(points[i], text)}</span></div>`).join('');
    const pane = img
      ? `<img src="${esc(img)}" alt="">`
      : `<span class="sp-image-empty" style="color:${hex(t.onPrimary)}">${esc(L.imagePending)}</span>`;
    const hasSummary = Boolean(String(d.summary || '').trim());
    const variant = d.imageVariant || (hasSummary ? 'split' : 'bleed');
    const ghost = variant === 'bleed'
      ? `<span class="sp-image-ghost" style="color:${hex(t.primary)}">${pad2(d.pageNum)}</span>`
      : '';
    return `<div class="sp sp-has-image sp-image-${variant}${hasSummary ? ' sp-has-summary' : ''}" style="background:${hex(t.bg, 'FFFFFF')};color:${hex(t.ink)};${fontStyle(t)}">` +
      `${head(t, d)}${ghost}<div class="sp-body sp-body-image"><div class="sp-list">${rows}</div></div>` +
      `<div class="sp-image-pane" style="background:${hex(t.secondary)}">${pane}` +
      (variant === 'split' ? `<span class="sp-image-strip" style="background:${hex(t.primary)}"></span>` : '') +
      `</div>${foot(t, d, false)}</div>`;
  }

  function renderStats(d, t) {
    const metrics = (d.metrics || []).filter(Boolean);
    const count = metrics.length || 1;
    const valueSize = count >= 4 ? '3.2cqw' : count === 3 ? '3.8cqw' : '4.4cqw';
    const cards = metrics.map((metric) => `<div class="sp-stat" style="background:${hex(t.surfaceAlt)};border-color:${hex(t.line)}">` +
      `<span class="sp-dash" style="background:${hex(t.primary)}"></span>` +
      `<span class="sp-stat-value" style="color:${hex(t.primaryText)};font-size:${valueSize}">${esc(metric.value)}</span>` +
      `<span class="sp-dash sp-dash-soft" style="background:${hex(t.accentOnLight)}"></span>` +
      `<span class="sp-stat-label" style="color:${hex(t.ink)}">${esc(metric.label)}</span></div>`).join('');
    return lightShell(t, d, `<div class="sp-grid-cards" style="grid-template-columns:repeat(${count},minmax(0,1fr))">${cards}</div>`);
  }

  function renderInsight(t, s) {
    const L = labelsOf(t);
    const insightRow = (label, value) => `<div class="sp-insight-row"><span>${label}</span><b>${esc(value)}</b></div>`;
    return `<div class="sp-insight" style="background:${hex(t.primary)};color:${hex(t.onPrimary)}">` +
      `<div class="sp-insight-kicker">${esc(L.insightKicker)}</div>` +
      `<div class="sp-insight-max">${esc(fmtValue(s.maxValue, s.unit))}</div>` +
      `<div class="sp-insight-label">${esc(fmt(L.insightMax, { label: s.labels[s.maxIndex] || '' }))}</div>` +
      `<div class="sp-insight-divider" style="background:${hex(t.onPrimary)}"></div>` +
      insightRow(esc(L.insightAverage), fmtValue(s.average, s.unit)) +
      insightRow(esc(L.insightLowest), `${fmtValue(s.minValue, s.unit)} · ${s.labels[s.minIndex] || ''}`) +
      `<div class="sp-insight-foot">${esc(fmt(L.insightFoot, {
        range: fmtValue(s.maxValue - s.minValue, s.unit),
        count: s.values.length
      }))}</div></div>`;
  }

  function renderChart(d, t) {
    const L = labelsOf(t);
    const s = d.series || { labels: [], values: [], unit: '' };
    const max = s.maxValue > 0 ? s.maxValue : 1;
    const rows = s.labels.map((label, i) => ({ label, value: s.values[i] })).reverse();
    const bars = rows.map((row) => {
      const width = Math.max(3, Math.round((row.value / max) * 100));
      return `<div class="sp-chart-row">` +
        `<span class="sp-chart-label" style="color:${hex(t.ink)}">${esc(row.label)}</span>` +
        `<span class="sp-chart-track"><span class="sp-chart-fill" style="width:${width}%;background:${hex(t.primary)}"></span></span>` +
        `<span class="sp-chart-val" style="color:${hex(t.ink)}">${esc(fmtNumber(row.value))}</span></div>`;
    }).join('');
    const chartCard = `<div class="sp-chart-card" style="background:${hex(t.surface)};border-color:${hex(t.line)}">` +
      `<div class="sp-chart-unit" style="color:${hex(t.muted)}">${esc(fmt(L.chartUnit, { unit: s.unit || L.chartDefaultUnit }))}</div>` +
      `<div class="sp-chart-rows">${bars}</div></div>`;
    return lightShell(t, d, `<div class="sp-chart-grid">${chartCard}${renderInsight(t, s)}</div>`);
  }

  function pieGradient(colors, values) {
    const total = values.reduce((sum, value) => sum + Math.max(0, value), 0) || 1;
    let cursor = 0;
    const stops = values.map((value, index) => {
      const start = (cursor / total) * 100;
      cursor += Math.max(0, value);
      const end = (cursor / total) * 100;
      return `${colors[index % colors.length]} ${start.toFixed(2)}% ${end.toFixed(2)}%`;
    });
    return `conic-gradient(${stops.join(',')})`;
  }

  function renderPie(d, t) {
    const L = labelsOf(t);
    const s = d.series || { labels: [], values: [], unit: '', total: 0 };
    const colors = [t.primary, t.secondary, t.accentOnLight, t.primaryText, t.muted, t.accent].map((c) => hex(c));
    const total = s.total > 0 ? s.total : 1;
    const legend = s.labels.map((label, index) => {
      const value = s.values[index];
      const share = fmtNumber(Math.round((value / total) * 1000) / 10);
      return `<div class="sp-pie-row" style="border-color:${hex(t.line)}">` +
        `<span class="sp-pie-swatch" style="background:${colors[index % colors.length]}"></span>` +
        `<span class="sp-pie-label" style="color:${hex(t.ink)}">${esc(label)}</span>` +
        `<span class="sp-pie-val" style="color:${hex(t.primaryText)}">${esc(fmtValue(value, s.unit))} · ${share}%</span></div>`;
    }).join('');
    const chartCard = `<div class="sp-chart-card sp-pie-card" style="background:${hex(t.surface)};border-color:${hex(t.line)}">` +
      `<div class="sp-chart-unit" style="color:${hex(t.muted)}">${esc(fmt(L.chartUnit, { unit: s.unit || L.chartDefaultUnit }))}</div>` +
      `<div class="sp-pie-donut" style="background:${pieGradient(colors, s.values)}">` +
      // Only the ring has a hole; a pie is solid, which is what the exported
      // chart draws too.
      (d.chartKind === 'doughnut' ? `<span class="sp-pie-hole" style="background:${hex(t.surface)}"></span>` : '') +
      `</div></div>`;
    const panel = `<div class="sp-pie-panel" style="background:${hex(t.surfaceAlt)};border-color:${hex(t.line)}">` +
      `<div class="sp-pie-panel-title" style="color:${hex(t.primaryText)}">${esc(L.pieShareLabel)}</div>${legend}</div>`;
    return lightShell(t, d, `<div class="sp-chart-grid">${chartCard}${panel}</div>`);
  }

  function renderLine(d, t) {
    const L = labelsOf(t);
    const s = d.series || { labels: [], values: [], unit: '' };
    const values = s.values.length ? s.values : [0];
    const max = s.maxValue > 0 ? s.maxValue : 1;
    const W = 520;
    const H = 250;
    const left = 26;
    const right = 26;
    const top = 34;
    const bottom = 42;
    const plotW = W - left - right;
    const plotH = H - top - bottom;
    const step = values.length > 1 ? plotW / (values.length - 1) : 0;
    const xAt = (i) => (values.length > 1 ? left + i * step : W / 2);
    const yAt = (v) => top + plotH - (Math.max(0, v) / max) * plotH;
    const grid = [0, 0.5, 1].map((ratio) => {
      const y = top + plotH * ratio;
      return `<line x1="${left}" y1="${y}" x2="${W - right}" y2="${y}" stroke="${hex(t.line)}" stroke-width="1"></line>`;
    }).join('');
    const points = values.map((v, i) => `${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`).join(' ');
    const dots = values.map((v, i) =>
      `<circle cx="${xAt(i).toFixed(1)}" cy="${yAt(v).toFixed(1)}" r="4.5" fill="${hex(t.primary)}" stroke="${hex(t.surface)}" stroke-width="2"></circle>` +
      `<text x="${xAt(i).toFixed(1)}" y="${(yAt(v) - 12).toFixed(1)}" text-anchor="middle" font-size="13" font-weight="700" fill="${hex(t.ink)}">${esc(fmtNumber(v))}</text>`).join('');
    const xLabels = s.labels.map((label, i) =>
      `<text x="${xAt(i).toFixed(1)}" y="${H - 14}" text-anchor="middle" font-size="12" fill="${hex(t.muted)}">${esc(label)}</text>`).join('');
    const svg = `<svg class="sp-line-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(d.title || '')}">` +
      `${grid}` +
      // The area variant fills the area under the curve.
      (d.chartKind === 'area'
        ? `<polygon points="${left},${(top + plotH).toFixed(1)} ${points} ${(W - right).toFixed(1)},${(top + plotH).toFixed(1)}" fill="${hex(t.primary)}" fill-opacity="0.28"></polygon>`
        : '') +
      `<polyline points="${points}" fill="none" stroke="${hex(t.primary)}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"></polyline>` +
      `${dots}${xLabels}</svg>`;
    const chartCard = `<div class="sp-chart-card sp-line-card" style="background:${hex(t.surface)};border-color:${hex(t.line)}">` +
      `<div class="sp-chart-unit" style="color:${hex(t.muted)}">${esc(fmt(L.chartUnit, { unit: s.unit || L.chartDefaultUnit }))}</div>${svg}</div>`;
    return lightShell(t, d, `<div class="sp-chart-grid">${chartCard}${renderInsight(t, s)}</div>`);
  }

  function renderTable(d, t) {
    const L = labelsOf(t);
    const table = d.table || { header: [], rows: [] };
    if (!table.header.length) {
      return lightShell(t, d, `<div class="sp-empty" style="color:${hex(t.muted)}">${esc(L.emptyContent)}</div>`);
    }
    const shares = table.colWidths && table.colWidths.length === table.columns
      ? table.colWidths
      : Array(table.columns || 1).fill(100 / Math.max(table.columns || 1, 1));
    const headCells = table.header.map((cell, index) =>
      `<th style="background:${hex(t.primary)};color:${hex(t.onPrimary)};width:${shares[index]}%">${esc(cell)}</th>`).join('');
    const bodyRows = table.rows.map((row, rowIndex) => `<tr>` + row.map((cell, index) =>
      `<td style="width:${shares[index]}%;background:${hex(rowIndex % 2 === 0 ? t.surfaceAlt : t.surface)};color:${hex(t.ink)};border-color:${hex(t.line)}">${esc(cell)}</td>`).join('') + `</tr>`).join('');
    const tableHtml = `<div class="sp-table-wrap" style="border-color:${hex(t.line)};background:${hex(t.surface)}">` +
      `<table class="sp-table"><thead><tr>${headCells}</tr></thead><tbody>${bodyRows}</tbody></table></div>`;
    return lightShell(t, d, tableHtml);
  }

  function renderSteps(d, t) {
    const steps = d.steps || [];
    const count = steps.length || 1;
    const items = steps.map((step, i) => `<div class="sp-step">` +
      `<div class="sp-step-label" style="color:${hex(t.primaryText)}">${esc(step.label)}</div>` +
      `<div class="sp-step-dot" style="background:${hex(t.primary)};color:${hex(t.onPrimary)}">${pad2(i + 1)}</div>` +
      `<div class="sp-step-card" style="background:${hex(t.surfaceAlt)};border-color:${hex(t.line)}">` +
      `<span class="sp-dash" style="background:${hex(t.primary)}"></span>` +
      `<div class="sp-step-title" style="color:${hex(t.ink)}">${esc(step.title)}</div>` +
      `<div class="sp-step-body" style="color:${hex(t.muted)}">${esc(step.body)}</div></div></div>`).join('');
    return lightShell(t, d, `<div class="sp-steps" style="grid-template-columns:repeat(${count},minmax(0,1fr))">` +
      `<span class="sp-steps-track" style="background:${hex(t.line)}"></span>${items}</div>`);
  }

  function renderCompare(d, t) {
    const L = labelsOf(t);
    const panels = d.panels || [];
    const html = panels.map((panel, i) => {
      const filled = i === 1;
      const kicker = filled ? L.compareAfter : L.compareBefore;
      return `<div class="sp-compare-panel ${filled ? 'is-after' : 'is-before'}" style="background:${filled ? hex(t.primary) : hex(t.surfaceAlt)};border-color:${filled ? hex(t.primary) : hex(t.line)}">` +
        `<span class="sp-dash" style="background:${filled ? hex(t.accentOnPrimary) : hex(t.muted)}"></span>` +
        `<div class="sp-compare-kicker" style="color:${filled ? hex(t.accentOnPrimary) : hex(t.muted)}">${esc(kicker)}</div>` +
        `<div class="sp-compare-title" style="color:${filled ? hex(t.onPrimary) : hex(t.muted)}">${esc(panel.heading)}</div>` +
        `<div class="sp-compare-body" style="color:${filled ? hex(t.onPrimary) : hex(t.muted)}">${esc(panel.body)}</div></div>`;
    }).join('');
    return lightShell(t, d, `<div class="sp-compare"><div class="sp-compare-grid">${html}</div>` +
      `<span class="sp-vs" style="background:${hex(t.primary)};color:${hex(t.onPrimary)};border-color:${hex(t.bg)}">VS</span></div>`);
  }

  function renderCards(d, t) {
    const items = (d.items || []).slice(0, 6);
    const points = d.points || [];
    const count = items.length || 1;
    const isBold = items.every((text) => String(text).length <= 18);
    const size = count === 2 ? '2.1cqw' : count === 3 ? '1.85cqw' : '1.6cqw';
    const cards = items.map((text, i) => `<div class="sp-card sp-card-frameless"` +
      (i > 0 ? ` style="border-left-color:${hex(t.line)}"` : '') + `>` +
      `<span class="sp-card-index" style="color:${hex(t.line)}">${pad2(i + 1)}</span>` +
      `<span class="sp-dash" style="background:${hex(t.primary)}"></span>` +
      `<div class="sp-card-text" style="color:${hex(t.ink)};font-size:${size};${isBold ? 'font-weight:700;' : ''}">${pointHtml(points[i], text)}</div></div>`).join('');
    return lightShell(t, d, `<div class="sp-grid-cards sp-grid-cards-frameless" style="grid-template-columns:repeat(${count},minmax(0,1fr))">${cards}</div>`);
  }

  function renderBullets(d, t) {
    const L = labelsOf(t);
    const items = (d.items || []).slice(0, 6);
    const points = d.points || [];
    const rows = items.length === 0
      ? `<div class="sp-empty" style="color:${hex(t.muted)}">${esc(L.emptyContent)}</div>`
      : items.map((text, i) => `<div class="sp-bullet sp-bullet-frameless" style="border-bottom-color:${hex(t.line)}">` +
          `<span class="sp-bullet-num" style="color:${hex(t.primaryText)}">${pad2(i + 1)}</span>` +
          `<span class="sp-bullet-text" style="color:${hex(t.ink)}">${pointHtml(points[i], text)}</span></div>`).join('');
    return lightShell(t, d, `<div class="sp-bullets sp-bullets-frameless">${rows}</div>`);
  }

  function renderTimeline(d, t) {
    const points = d.points || [];
    const count = points.length || 1;
    const nodes = points.map((point, i) => `<div class="sp-tl-col">` +
      `<div class="sp-tl-label" style="color:${hex(t.primaryText)}">${esc(point.label)}</div>` +
      `<div class="sp-tl-node" style="background:${hex(t.primary)};color:${hex(t.onPrimary)}">${pad2(i + 1)}</div>` +
      `<span class="sp-tl-dash" style="background:${hex(t.accentOnLight)}"></span>` +
      `<div class="sp-tl-body" style="color:${hex(t.ink)}">${esc(point.body)}</div></div>`).join('');
    return lightShell(t, d, `<div class="sp-tl" style="--tl-cols:${count};grid-template-columns:repeat(${count},minmax(0,1fr))">` +
      `<span class="sp-tl-track" style="background:${hex(t.line)}"></span>` +
      `<span class="sp-tl-track-accent" style="background:${hex(t.primary)}"></span>${nodes}</div>`);
  }

  function renderLayerStack(d, t) {
    const layers = d.layers || [];
    const bands = layers.map((layer, i) => {
      const isPrimary = i === 0;
      return `<div class="sp-layer" style="background:${isPrimary ? hex(t.primary) : hex(t.surfaceAlt)};border-color:${hex(t.line)}">` +
        `<span class="sp-layer-accent" style="background:${isPrimary ? hex(t.accentOnPrimary) : hex(t.primary)}"></span>` +
        `<div class="sp-layer-label" style="color:${isPrimary ? hex(t.onPrimary) : hex(t.primaryText)}">${esc(layer.label)}</div>` +
        `<span class="sp-layer-rule" style="background:${isPrimary ? hex(t.onPrimary) : hex(t.line)};opacity:${isPrimary ? 0.4 : 1}"></span>` +
        `<div class="sp-layer-body" style="color:${isPrimary ? hex(t.onPrimary) : hex(t.ink)}">${esc(layer.body)}</div></div>`;
    }).join('');
    return lightShell(t, d, `<div class="sp-layers">${bands}</div>`);
  }

  function renderBento(d, t) {
    const cards = d.cards || [];
    if (!cards.length) {
      return lightShell(t, d, `<div class="sp-empty" style="color:${hex(t.muted)}">${esc(labelsOf(t).emptyContent)}</div>`);
    }
    const hero = cards[0];
    const rest = cards.slice(1);
    const cols = rest.length <= 3 ? 1 : 2;
    const heroHtml = `<div class="sp-bento-hero" style="background:${hex(t.primary)}">` +
      `<span class="sp-dash" style="background:${hex(t.accentOnPrimary)}"></span>` +
      `<div class="sp-bento-hero-label" style="color:${hex(t.onPrimary)}">${esc(hero.prefix)}</div>` +
      `<div class="sp-bento-hero-body" style="color:${hex(t.onPrimary)}">${esc(hero.detail)}</div></div>`;
    const restHtml = rest.map((card) => `<div class="sp-bento-cell" style="background:${hex(t.surfaceAlt)};border-color:${hex(t.line)}">` +
      `<span class="sp-dash" style="background:${hex(t.primary)}"></span>` +
      `<div class="sp-bento-label" style="color:${hex(t.ink)}">${esc(card.prefix)}</div>` +
      `<div class="sp-bento-body" style="color:${hex(t.ink)}">${esc(card.detail)}</div></div>`).join('');
    return lightShell(t, d, `<div class="sp-bento">${heroHtml}` +
      `<div class="sp-bento-rest" style="grid-template-columns:repeat(${cols},minmax(0,1fr))">${restHtml}</div></div>`);
  }

  function renderFunnel(d, t) {
    const s = d.series || { labels: [], values: [], unit: '', maxValue: 0 };
    const max = s.maxValue > 0 ? s.maxValue : 1;
    const bands = s.labels.map((label, i) => {
      const value = s.values[i];
      const width = 32 + Math.max(0, Math.min(1, value / max)) * 54;
      return `<div class="sp-funnel-row">` +
        `<div class="sp-funnel-band" style="width:${width.toFixed(1)}%;background:${hex(t.primary)};color:${hex(t.onPrimary)}">` +
        `<span>${esc(label)}</span><b>${esc(fmtValue(value, s.unit))}</b></div></div>`;
    }).join('');
    return lightShell(t, d, `<div class="sp-funnel">${bands}</div>`);
  }

  // The diagram is an SVG painted from the same shape list the PPTX uses; it is
  // laid over the slide in slide-inch coordinates (viewBox 1000 x 562.5).
  function renderDiagram(d, t) {
    const shell = lightShell(t, d, '');
    const cls = d.diagramKind === 'infographic' ? 'sp-diagram sp-diagram-infographic' : 'sp-diagram';
    const overlay = `<div class="${cls}">${d.diagramSvg || ''}</div>`;
    return shell.replace(/<\/div>$/, overlay + '</div>');
  }

  function renderContent(d, t, img) {
    switch (d.layout) {
      case 'diagram': return renderDiagram(d, t);
      case 'section': return renderSection(d, t);
      case 'statement': return renderStatement(d, t);
      case 'stats': return renderStats(d, t);
      case 'chart': return renderChart(d, t);
      case 'line': return renderLine(d, t);
      case 'pie': return renderPie(d, t);
      case 'table': return renderTable(d, t);
      case 'steps': return renderSteps(d, t);
      case 'compare': return renderCompare(d, t);
      case 'funnel': return renderFunnel(d, t);
      case 'timeline_horizontal': return renderTimeline(d, t);
      case 'layer_stack': return renderLayerStack(d, t);
      case 'bento_asymmetric': return renderBento(d, t);
      case 'cards': return renderCards(d, t);
      case 'image': return renderImageLayout(d, t, img);
      default: return renderBullets(d, t);
    }
  }

  function renderSlide(descriptor, model, images = {}) {
    const t = (model && model.theme) || {};
    const d = { ...descriptor, deckTitle: descriptor.deckTitle || (model && model.deckTitle) || '' };
    const img = d.hasImage ? (images[d.outlineIndex] || '') : '';
    if (d.kind === 'cover') return renderCover(d, t, img);
    if (d.kind === 'toc') return renderToc(d, t);
    if (d.kind === 'closing') return renderClosing(d, t);
    return renderContent(d, t, img);
  }

  function renderInto(host, descriptor, model, images) {
    if (!host || !descriptor) return;
    host.innerHTML = renderSlide(descriptor, model, images);
  }

  window.SlidePreview = { renderSlide, renderInto };
})();
