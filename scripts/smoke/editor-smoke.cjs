// Editor smoke test: drives the real renderer (preload + IPC) through the
// batch-2 workflow — draft restore, outline add/duplicate/move/delete, outline
// JSON/Markdown export + import, single-page illustration regeneration and
// cancelling a running illustration batch.
// Run: npx electron scripts/smoke/editor-smoke.cjs
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');

const root = path.resolve(__dirname, '..', '..');
const { buildPreviewModel } = require(path.join(root, 'src', 'main', 'slide-preview.js'));

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const TINY_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

const draftOutline = [
  { page: 1, title: '草稿封面', summary: '草稿副标题', content: [], notes: '', visual: '' },
  { page: 2, title: '目录', summary: '', content: [], notes: '', visual: '' },
  { page: 3, title: '第一部分 现状', summary: '现状核心判断', content: ['要点一'], notes: '', visual: '' },
  { page: 4, title: '关键指标', summary: '三个数字', content: ['42% 留存率', '18% 转化', '27% 复购'], notes: '', visual: '' }
];

const draftCalls = [];
const exportCalls = [];
const cancelCalls = [];
let importCount = 0;

ipcMain.handle('get-settings', () => ({
  apiEndpoint: 'https://example.com/v1',
  modelName: 'm',
  apiKey: 'sk-smoke',
  temperature: 0.7,
  maxTokens: 4000,
  reasoningEffort: 'none',
  outputPath: './output',
  customThemePrimary: '',
  contentDirection: 'auto',
  imageProvider: 'local',
  imageConfigMode: 'shared',
  imageModel: '',
  imageApiEndpoint: '',
  imageApiKey: ''
}));
ipcMain.handle('get-themes', () => []);
ipcMain.handle('get-templates', () => []);
ipcMain.handle('preview-model', async (event, params) => ({
  success: true,
  model: buildPreviewModel(params)
}));
ipcMain.handle('load-draft', async () => ({
  success: true,
  draft: {
    content: { title: '草稿演示', outline: draftOutline },
    images: { 0: TINY_PNG },
    themeId: 'emerald',
    topic: '草稿演示',
    direction: 'auto',
    savedAt: Date.now() - 60000
  }
}));
ipcMain.handle('save-draft', async (event, draft) => {
  draftCalls.push(draft);
  return { success: true, saved: true, droppedImages: false };
});
ipcMain.handle('clear-draft', async () => ({ success: true }));
// The draft keeps its illustrations as separate files and only references
// them, so the smoke test has to stand in for both halves of that pair.
const savedDraftImages = new Map();
ipcMain.handle('save-draft-image', async (event, dataUrl) => {
  const name = `smoke-${savedDraftImages.size}.png`;
  savedDraftImages.set(name, dataUrl);
  return { success: true, name };
});
ipcMain.handle('read-draft-image', async (event, name) => ({
  success: savedDraftImages.has(name),
  dataUrl: savedDraftImages.get(name) || ''
}));
ipcMain.handle('export-outline', async (event, params) => {
  exportCalls.push(params);
  return { success: true, output: `E:/tmp/outline.${params.format}` };
});
ipcMain.handle('import-outline', async () => {
  importCount += 1;
  return {
    success: true,
    fileName: `imported-${importCount}.json`,
    content: {
      title: '导入演示',
      outline: [
        { page: 1, title: '导入封面', summary: '导入副标题', content: [], notes: '', visual: '' },
        { page: 2, title: '目录', summary: '', content: [], notes: '', visual: '' },
        { page: 3, title: '导入正文页', summary: '主旨', content: ['要点 A', '要点 B'], notes: '', visual: '' }
      ]
    }
  };
});
ipcMain.handle('render-visual', async (event, params) => {
  await sleep(220);
  return { success: true, dataUrl: TINY_PNG, motif: params.motif || 'horizon', style: params.style || 'studio3d' };
});
ipcMain.handle('resolve-deck-styles', async () => ({
  success: true,
  primary: 'studio3d',
  secondary: 'neon',
  locked: false
}));
ipcMain.handle('generate-image', async () => ({ success: false, error: 'cloud disabled in smoke' }));
ipcMain.handle('cancel-request', async (event, requestId) => {
  cancelCalls.push(requestId);
  return { success: true };
});
ipcMain.handle('open-external', async () => ({ success: true }));

async function runChecks(win) {
  const failures = [];
  const readState = () => win.webContents.executeJavaScript(`(() => {
    const outline = Array.from(document.querySelectorAll('.page-editor-item')).map((item) => ({
      id: item.id,
      title: item.querySelector('input[id^="title-"]') ? item.querySelector('input[id^="title-"]').value : '',
      ops: item.querySelectorAll('[data-page-action]').length,
      regen: Boolean(item.querySelector('[data-regen-image]')),
      hasImage: Boolean(item.querySelector('#img-page-' + item.id.replace('page-', '') + ' img'))
    }));
    const cancelBtn = document.getElementById('cancelImgBtn');
    return {
      outline,
      title: document.querySelector('.editor-title') ? document.querySelector('.editor-title').textContent : '',
      status: document.getElementById('statusText') ? document.getElementById('statusText').textContent : '',
      draftHint: document.getElementById('draftHint') ? document.getElementById('draftHint').textContent : '',
      banner: Boolean(document.querySelector('.draft-banner')),
      outputVisible: !document.getElementById('outputArea').classList.contains('d-none'),
      errorVisible: !document.getElementById('errorArea').classList.contains('d-none'),
      errorText: document.getElementById('errorText') ? document.getElementById('errorText').textContent : '',
      cancelVisible: Boolean(cancelBtn && !cancelBtn.classList.contains('d-none')),
      theme: document.getElementById('styleSelect') ? document.getElementById('styleSelect').value : ''
    };
  })()`);
  const click = (selector) => win.webContents.executeJavaScript(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return false;
    el.click();
    return true;
  })()`);

  await sleep(900);
  const initial = await readState();
  if (!initial.banner) failures.push('draft banner not shown');

  await click('#restoreDraftBtn');
  await sleep(400);
  const restored = await readState();
  if (restored.banner) failures.push('draft banner not removed after restore');
  if (restored.title !== '草稿演示') failures.push(`restored title: ${restored.title}`);
  if (restored.theme !== 'emerald') failures.push(`restored theme: ${restored.theme}`);
  if (restored.outline.length !== 4) failures.push(`restored pages: ${restored.outline.length}`);
  if (restored.outline[0].ops !== 0 || restored.outline[1].ops !== 0) failures.push('cover/toc should be locked');
  if (restored.outline[2].ops !== 4 || restored.outline[3].ops !== 4) failures.push('content pages should expose 4 ops');
  if (!restored.outline[0].regen) failures.push('cover regen button should exist');
  if (restored.outline[1].regen) failures.push('toc regen button should not exist');
  if (!restored.outline[0].hasImage) failures.push('restored image missing');

  // Duplicate page 3 (index 2) -> 5 pages, copy sits at index 3.
  await click('#page-2 [data-page-action="duplicate"]');
  await sleep(250);
  let state = await readState();
  if (state.outline.length !== 5) failures.push(`duplicate count: ${state.outline.length}`);
  if (state.outline[3].title !== '第一部分 现状（副本）') failures.push(`duplicate title: ${state.outline[3].title}`);
  if (state.outline[2].ops !== 4 || state.outline[1].ops !== 0) failures.push('ops buttons after duplicate');

  // Move the copy up (index 3 -> 2).
  await click('#page-3 [data-page-action="up"]');
  await sleep(250);
  state = await readState();
  if (state.outline[2].title !== '第一部分 现状（副本）') failures.push(`move up: ${state.outline[2].title}`);

  // Delete the copy at index 2 -> back to 4 pages.
  await click('#page-2 [data-page-action="delete"]');
  await sleep(250);
  state = await readState();
  if (state.outline.length !== 4) failures.push(`delete count: ${state.outline.length}`);
  if (state.outline[2].title !== '第一部分 现状') failures.push(`delete order: ${state.outline[2].title}`);

  // Add page at the end.
  await click('#addPageBtn');
  await sleep(250);
  state = await readState();
  if (state.outline.length !== 5) failures.push(`add count: ${state.outline.length}`);
  if (state.outline[4].title !== '新页面') failures.push(`add title: ${state.outline[4].title}`);

  // Draft autosave debounce should fire after ~0.9s.
  await sleep(1300);
  if (draftCalls.length === 0) failures.push('draft never autosaved');
  // The draft must reference its illustrations instead of embedding them: the
  // inline form used to push megabytes of base64 through every autosave.
  const lastDraft = draftCalls[draftCalls.length - 1];
  if (lastDraft && lastDraft.images && Object.keys(lastDraft.images).length) {
    failures.push('draft still embeds inline images');
  }
  if (lastDraft && (!lastDraft.imageRefs || !Object.keys(lastDraft.imageRefs).length)) {
    failures.push('draft lost its image references');
  }
  state = await readState();
  if (!state.draftHint.includes('草稿已自动保存')) failures.push(`draft hint: ${state.draftHint}`);

  // Export outline as JSON and Markdown.
  await click('#exportJsonBtn');
  await sleep(250);
  await click('#exportMdBtn');
  await sleep(250);
  if (exportCalls.map((call) => call.format).join(',') !== 'json,md') failures.push(`export formats: ${JSON.stringify(exportCalls)}`);
  if (!exportCalls[0].content || exportCalls[0].content.outline.length !== 5) failures.push('exported content is stale');
  state = await readState();
  if (!state.outputVisible) failures.push('output area not shown after outline export');

  // Single page illustration regeneration (local mock with 220ms delay).
  await click('[data-regen-image="4"]');
  await sleep(700);
  state = await readState();
  if (!state.outline[4].hasImage) failures.push('single-page image not regenerated');
  if (!state.status.includes('第 5 页配图已更新')) failures.push(`regen status: ${state.status}`);

  // Cancel a running batch: start, then cancel before more pages finish.
  await click('#generateImgBtn');
  await sleep(80);
  state = await readState();
  if (!state.cancelVisible) failures.push('cancel button not visible during batch');
  await click('#cancelImgBtn');
  await sleep(900);
  state = await readState();
  if (cancelCalls.length === 0) failures.push('cancel-request not invoked');
  if (!state.status.includes('已取消配图生成')) failures.push(`cancel status: ${state.status}`);
  if (state.cancelVisible) failures.push('cancel button still visible after batch');

  // Import outline replaces the deck with the imported pages.
  await click('#importOutlineBtn');
  await sleep(400);
  state = await readState();
  if (state.title !== '导入演示') failures.push(`import title: ${state.title}`);
  if (state.outline.length !== 3) failures.push(`import pages: ${state.outline.length}`);
  if (state.outline[2].title !== '导入正文页') failures.push(`import page 3: ${state.outline[2].title}`);

  console.log('FINAL_STATE', JSON.stringify({
    title: state.title,
    pages: state.outline.length,
    draftCalls: draftCalls.length,
    exportFormats: exportCalls.map((call) => call.format),
    cancelCalls: cancelCalls.length,
    status: state.status
  }));
  return failures;
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 1440,
    height: 1000,
    show: false,
    webPreferences: { preload: path.join(root, 'preload.js'), contextIsolation: true, nodeIntegration: false }
  });
  const errors = [];
  win.webContents.on('console-message', (event, level, message) => {
    if (level >= 2 && !/Content-Security-Policy/.test(message)) errors.push(message.slice(0, 200));
  });
  try {
    await win.loadFile(path.join(root, 'src', 'index.html'));
    const failures = await runChecks(win);
    if (errors.length > 0) failures.push(`console errors: ${errors.join(' | ')}`);
    if (failures.length > 0) {
      console.error('SMOKE_FAILED', failures.join('; '));
      app.exit(1);
      return;
    }
    console.log('SMOKE_OK');
    app.exit(0);
  } catch (err) {
    console.error('SMOKE_FAILED', err && err.stack ? err.stack : err);
    app.exit(1);
  }
});

setTimeout(() => {
  console.error('SMOKE_TIMEOUT');
  app.exit(2);
}, 60000);
