// Window geometry persistence + screen sanity checks. Bounds saved on one
// monitor setup can end up off-screen after a display is unplugged, so every
// loaded state is fitted back into the currently available work areas.
const { log } = require('./log');
const fsDefault = require('fs');
const path = require('path');

// The narrow end of the range is what the responsive breakpoints in
// styles.css (980 / 860 / 720 px) are built for: a 1366x768 laptop at 150%
// scaling only offers ~910 CSS pixels, so a 960 px floor would have squeezed
// the window past the point the layout can use.
const DEFAULT_WINDOW = { width: 1240, height: 820, minWidth: 720, minHeight: 560 };
const MIN_VISIBLE_WIDTH = 120;
const MIN_VISIBLE_HEIGHT = 48;

function toFiniteNumber(value) {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function normalizeState(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const state = {};
  ['x', 'y', 'width', 'height'].forEach((key) => {
    const numeric = toFiniteNumber(raw[key]);
    if (numeric !== null) state[key] = Math.round(numeric);
  });
  if (raw.isMaximized === true) state.isMaximized = true;
  return state;
}

function loadWindowState(filePath, fsImpl = fsDefault) {
  try {
    if (!fsImpl.existsSync(filePath)) return {};
    const parsed = JSON.parse(fsImpl.readFileSync(filePath, 'utf8'));
    const state = normalizeState(parsed);
    const keys = Object.keys(state);
    if (keys.length === 0) return {};
    return state;
  } catch (err) {
    log.warn(`Failed to read window state ${filePath}, using defaults:`, err.message || err);
    return {};
  }
}

function saveWindowState(filePath, state, fsImpl = fsDefault) {
  const normalized = normalizeState(state);
  const tempPath = `${filePath}.tmp`;
  fsImpl.mkdirSync(path.dirname(filePath), { recursive: true });
  fsImpl.writeFileSync(tempPath, JSON.stringify(normalized, null, 2), 'utf8');
  fsImpl.renameSync(tempPath, filePath);
  return normalized;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

function visibleEnough(rect, display) {
  const overlapX = Math.min(rect.x + rect.width, display.x + display.width) - Math.max(rect.x, display.x);
  const overlapY = Math.min(rect.y + rect.height, display.y + display.height) - Math.max(rect.y, display.y);
  return overlapX >= MIN_VISIBLE_WIDTH && overlapY >= MIN_VISIBLE_HEIGHT;
}

function displayFor(rect, displays) {
  if (Array.isArray(displays) && displays.length > 0) {
    const hit = displays.find((area) => visibleEnough(rect, area));
    if (hit) return hit;
  }
  return displays && displays[0] ? displays[0] : { x: 0, y: 0, width: 1920, height: 1080 };
}

// Guarantees an on-screen, reasonably sized window: width/height are clamped
// to the target work area, and off-screen positions are re-centred.
function fitWindowState(raw, displays, defaults = DEFAULT_WINDOW) {
  const state = normalizeState(raw);
  const areas = Array.isArray(displays) ? displays.filter((area) =>
    area && Number.isFinite(area.width) && Number.isFinite(area.height)) : [];
  const primary = areas[0] || { x: 0, y: 0, width: 1920, height: 1080 };
  const maxWidth = Math.max(defaults.minWidth, primary.width);
  const maxHeight = Math.max(defaults.minHeight, primary.height);
  const width = clamp(state.width ?? defaults.width, defaults.minWidth, maxWidth);
  const height = clamp(state.height ?? defaults.height, defaults.minHeight, maxHeight);
  const hasPosition = Number.isFinite(state.x) && Number.isFinite(state.y);
  const fitted = {
    width,
    height,
    x: Math.round(primary.x + (primary.width - width) / 2),
    y: Math.round(primary.y + (primary.height - height) / 2),
    isMaximized: Boolean(state.isMaximized)
  };
  if (!hasPosition) return fitted;
  const candidate = { x: state.x, y: state.y, width, height };
  if (areas.length === 0) {
    fitted.x = candidate.x;
    fitted.y = candidate.y;
    return fitted;
  }
  if (!areas.some((area) => visibleEnough(candidate, area))) return fitted;
  const area = displayFor(candidate, areas);
  fitted.x = Math.round(clamp(candidate.x, area.x, area.x + area.width - width));
  fitted.y = Math.round(clamp(candidate.y, area.y, area.y + area.height - height));
  return fitted;
}

function captureWindowState(win) {
  if (!win) return {};
  try {
    const bounds = typeof win.getNormalBounds === 'function' ? win.getNormalBounds() : win.getBounds();
    return normalizeState({
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      isMaximized: typeof win.isMaximized === 'function' ? win.isMaximized() : false
    });
  } catch (err) {
    log.warn('Failed to capture window state:', err.message || err);
    return {};
  }
}

module.exports = {
  DEFAULT_WINDOW,
  normalizeState,
  loadWindowState,
  saveWindowState,
  fitWindowState,
  captureWindowState
};
