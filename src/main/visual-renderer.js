// Rasterises locally generated SVG/HTML illustrations with Electron's built-in
// Chromium (the desktop counterpart of WebView2 CapturePreview). No Playwright,
// no sharp, no remote image API — just a hidden window and capturePage().
const {
  CANVAS_W,
  CANVAS_H,
  normalizeMotif,
  selectMotif,
  buildVisualHtml
} = require('./visual-art');

const CAPTURE_TIMEOUT_MS = 20000;
const SETTLE_MS = 60;
// Illustrations are fully opaque; JPEG at q92 keeps each slide image around
// 150 KB instead of 1.5+ MB while staying visually lossless at slide size.
const JPEG_QUALITY = 92;
let worker = null;
let captureQueue = Promise.resolve();

function runExclusive(task) {
  const run = captureQueue.then(task, task);
  captureQueue = run.catch(() => {});
  return run;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createWorker() {
  // Lazy require so unit tests and non-Electron tooling can load this module.
  const { BrowserWindow } = require('electron');
  worker = new BrowserWindow({
    width: CANVAS_W,
    height: CANVAS_H,
    useContentSize: true,
    show: false,
    frame: false,
    skipTaskbar: true,
    backgroundColor: '#0B1220',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
      paintWhenInitiallyHidden: true
    }
  });
  worker.webContents.setAudioMuted(true);
  worker.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  worker.webContents.on('will-navigate', (event) => event.preventDefault());
  worker.on('closed', () => { worker = null; });
  return worker;
}

function getWorker() {
  if (worker && !worker.isDestroyed()) return worker;
  return createWorker();
}

function withTimeout(promise, timeoutMs, message) {
  let timer = null;
  const timeout = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error(message)), timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function captureHtml(html, { width = CANVAS_W, height = CANVAS_H } = {}) {
  return runExclusive(async () => {
    const win = getWorker();
    win.setContentSize(width, height);
    const dataUrl = `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
    await withTimeout(win.loadURL(dataUrl), CAPTURE_TIMEOUT_MS, '本地配图渲染超时');
    // Give Chromium a moment to finish the first composited frame before capture.
    await delay(SETTLE_MS);
    const image = await withTimeout(
      win.webContents.capturePage({ x: 0, y: 0, width, height }),
      CAPTURE_TIMEOUT_MS,
      '本地配图截图超时'
    );
    if (!image || image.isEmpty()) throw new Error('本地配图渲染结果为空');
    return image.toJPEG(JPEG_QUALITY);
  });
}

async function renderVisual({ theme, page, index = 0, motif, previousMotif, previousStyle, style, topic = '', direction = 'auto', variant = 0, role = 'content' }) {
  const wanted = normalizeMotif(motif) || selectMotif(page, index, previousMotif, topic);
  const built = buildVisualHtml({
    theme,
    page,
    index,
    motif: wanted,
    style,
    topic,
    direction,
    variant,
    previousStyle,
    role
  });
  const jpeg = await captureHtml(built.html);
  return {
    dataUrl: `data:image/jpeg;base64,${jpeg.toString('base64')}`,
    // The scene is vector artwork to begin with, so the PPTX can embed the
    // SVG itself and stay sharp on any projector.
    svgDataUrl: `data:image/svg+xml;base64,${Buffer.from(built.svg, 'utf8').toString('base64')}`,
    motif: built.motif,
    style: built.style
  };
}

async function renderCustomSvg({ svg, backgroundColor = '#0B1220', width = CANVAS_W, height = CANVAS_H, motif = 'ai-svg', style = 'ai-svg' }) {
  const safeBg = `#${String(backgroundColor || '0B1220').replace(/^#/, '')}`;
  const html = `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8"><style>
html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:${safeBg};display:flex;align-items:center;justify-content:center;}
svg{display:block;max-width:100vw;max-height:100vh;width:100%;height:100%;}
</style></head><body>${svg}</body></html>`;
  const jpeg = await captureHtml(html, { width, height });
  return {
    dataUrl: `data:image/jpeg;base64,${jpeg.toString('base64')}`,
    motif,
    style
  };
}

function disposeVisualRenderer() {
  if (worker && !worker.isDestroyed()) worker.destroy();
  worker = null;
}

module.exports = { captureHtml, renderVisual, renderCustomSvg, disposeVisualRenderer };
