// PDF / PNG export. Reuses the live 16:9 preview markup inside a hidden
// Chromium window: one slide per capturePage() for PNG, all slides stacked for
// printToPDF(). No extra rendering library is needed.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { buildPreviewModel } = require('./slide-preview');

let worker = null;
let workerReady = false;
let exportQueue = Promise.resolve();

function runExclusive(task) {
  const run = exportQueue.then(task, task);
  exportQueue = run.catch(() => {});
  return run;
}

const EXPORT_WIDTH = 1280;
const EXPORT_HEIGHT = 720;
const EXPORT_TIMEOUT_MS = 60000;
const SETTLE_MS = 140;
const MIME_BY_EXT = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp'
};

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout(promise, timeoutMs, message) {
  let timer = null;
  const timeout = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error(message)), timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// "deck.png" -> ["deck-01.png", "deck-02.png", ...] next to the chosen file.
function buildPngPaths(filePath, count) {
  const parsed = path.parse(String(filePath || ''));
  const total = Math.max(0, Number(count) || 0);
  return Array.from({ length: total }, (_, index) =>
    path.join(parsed.dir, `${parsed.name}-${String(index + 1).padStart(2, '0')}.png`)
  );
}

// The preview can display data URLs, https URLs and local paths; export works
// on data / https URLs so each image is read once before the window opens.
function resolveExportImages(images) {
  const resolved = {};
  Object.entries(images || {}).forEach(([key, source]) => {
    const value = String(source || '').trim();
    if (!value) return;
    if (/^(data:|https?:\/\/)/i.test(value)) {
      resolved[key] = value;
      return;
    }
    try {
      if (!fs.existsSync(value)) return;
      const mime = MIME_BY_EXT[path.extname(value).toLowerCase()] || 'image/png';
      resolved[key] = `data:${mime};base64,${fs.readFileSync(value).toString('base64')}`;
    } catch (err) {
      console.warn(`Export image skipped (${key}): ${err.message || err}`);
    }
  });
  return resolved;
}

function buildExportPayload({ content, themeId, customPrimary, customTheme, themeMode = 'light', topic, images, language } = {}) {
  const imageIndexes = Object.keys(images || {}).map(Number).filter(Number.isFinite);
  const model = buildPreviewModel({ content, themeId, customPrimary, customTheme, themeMode, topic, imageIndexes, language });
  if (!model.slides.length) throw new Error('大纲为空，无法导出');
  return { model, images: resolveExportImages(images) };
}

// Electron reports file URLs from loadFile with Windows backslashes while
// pathToFileURL uses forward slashes; normalise both sides before comparing.
function normalizeFileUrl(value) {
  let decoded = String(value || '').split('#')[0];
  try {
    decoded = decodeURIComponent(decoded);
  } catch (err) {
    console.warn(`Export url decode skipped: ${err.message || err}`);
  }
  return decoded.replace(/\\/g, '/').toLowerCase();
}

function createExportWindow(pageFile) {
  const { BrowserWindow } = require('electron');
  const win = new BrowserWindow({
    width: EXPORT_WIDTH,
    height: EXPORT_HEIGHT,
    useContentSize: true,
    show: false,
    frame: false,
    skipTaskbar: true,
    backgroundColor: '#FFFFFF',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
      paintWhenInitiallyHidden: true
    }
  });
  const allowedUrl = normalizeFileUrl(pathToFileURL(pageFile).href);
  win.webContents.setAudioMuted(true);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  // Electron 28 also emits will-navigate for programmatic loadFile, so allow
  // only the export page itself and reject every other navigation.
  win.webContents.on('will-navigate', (event, url) => {
    if (normalizeFileUrl(url) !== allowedUrl) event.preventDefault();
  });
  return win;
}

// One hidden window is kept for the lifetime of the app. Electron 28 fails a
// fresh loadFile() with ERR_FAILED right after a hidden window is destroyed,
// and breaks capturePage() on a reloaded hidden window, so exports reuse the
// same loaded page and only swap the payload via SlideExport.setup().
function getExportWindow() {
  const pageFile = path.join(__dirname, '..', 'export.html');
  if (worker && !worker.isDestroyed()) return worker;
  worker = createExportWindow(pageFile);
  workerReady = false;
  worker.on('closed', () => {
    worker = null;
    workerReady = false;
  });
  return worker;
}

function disposeExportWindow() {
  if (worker && !worker.isDestroyed()) worker.destroy();
  worker = null;
  workerReady = false;
}

async function openExportWindow(payload) {
  const pageFile = path.join(__dirname, '..', 'export.html');
  const win = getExportWindow();
  try {
    if (!workerReady) {
      await withTimeout(win.loadFile(pageFile), EXPORT_TIMEOUT_MS, '导出窗口加载超时');
      workerReady = true;
    }
    await win.webContents.executeJavaScript(`window.SlideExport.setup(${JSON.stringify(payload)})`);
    await win.webContents.executeJavaScript('document.fonts.ready.then(() => true)');
    return win;
  } catch (err) {
    disposeExportWindow();
    throw err;
  }
}

async function exportPng({ payload, filePath, sendProgress }) {
  const count = payload.model.slides.length;
  const outputs = buildPngPaths(filePath, count);
  const win = await openExportWindow(payload);
  for (let i = 0; i < count; i += 1) {
    await withTimeout(
      win.webContents.executeJavaScript(`window.SlideExport.show(${i})`),
      EXPORT_TIMEOUT_MS,
      `第 ${i + 1} 页渲染超时`
    );
    await delay(SETTLE_MS);
    const image = await withTimeout(
      win.webContents.capturePage({ x: 0, y: 0, width: EXPORT_WIDTH, height: EXPORT_HEIGHT }),
      EXPORT_TIMEOUT_MS,
      `第 ${i + 1} 页截图超时`
    );
    if (!image || image.isEmpty()) throw new Error(`第 ${i + 1} 页导出结果为空`);
    fs.writeFileSync(outputs[i], image.toPNG());
    if (sendProgress) {
      sendProgress(Math.round(((i + 1) / count) * 100), `正在导出第 ${i + 1}/${count} 页图片...`);
    }
  }
  return { success: true, output: outputs[0], outputs, count };
}

async function exportPdf({ payload, filePath, sendProgress }) {
  const win = await openExportWindow(payload);
  await withTimeout(
    win.webContents.executeJavaScript('window.SlideExport.showAll()'),
    EXPORT_TIMEOUT_MS,
    'PDF 页面渲染超时'
  );
  await delay(SETTLE_MS);
  if (sendProgress) sendProgress(70, '正在生成 PDF...');
  const pdf = await withTimeout(
    win.webContents.printToPDF({
      printBackground: true,
      preferCSSPageSize: true,
      pageSize: { width: 13.333333, height: 7.5 },
      margins: { top: 0, bottom: 0, left: 0, right: 0 }
    }),
    EXPORT_TIMEOUT_MS,
    'PDF 生成超时'
  );
  if (!pdf || pdf.length === 0) throw new Error('PDF 导出结果为空');
  fs.writeFileSync(filePath, pdf);
  return { success: true, output: filePath, outputs: [filePath], count: payload.model.slides.length };
}

async function exportDeck({ format, filePath, payload, sendProgress }) {
  if (!filePath) return { success: false, canceled: true, error: '用户取消保存' };
  if (format !== 'png' && format !== 'pdf') {
    throw new Error(`不支持的导出格式: ${format}`);
  }
  return runExclusive(() => (
    format === 'png'
      ? exportPng({ payload, filePath, sendProgress })
      : exportPdf({ payload, filePath, sendProgress })
  ));
}

module.exports = {
  EXPORT_WIDTH,
  EXPORT_HEIGHT,
  buildPngPaths,
  resolveExportImages,
  buildExportPayload,
  exportDeck,
  disposeExportWindow
};
