// UI smoke test: loads src/index.html in Electron with mocked IPC handlers and
// checks the home page, brand header, Star nudges and the About tab.
// Run: npx electron scripts/smoke/ui-smoke.cjs
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');

const root = path.resolve(__dirname, '..', '..');
const { applyCsp } = require(path.join(root, 'src', 'main', 'csp.js'));

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const externalCalls = [];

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
  outputLanguage: 'zh',
  imageProvider: 'local',
  imageConfigMode: 'shared',
  imageModel: '',
  imageApiEndpoint: '',
  imageApiKey: ''
}));
ipcMain.handle('get-themes', () => []);
ipcMain.handle('get-templates', () => ([
  { id: 'pitch', name: '融资路演', description: '午夜蓝配色，面向投资人。', themeId: 'midnight', direction: 'pitch', pages: 10 },
  { id: 'academic', name: '学术答辩汇报', description: '北欧灰配色，适合论文答辩。', themeId: 'nordic', direction: 'academic', pages: 14 }
]));
ipcMain.handle('preview-model', async () => ({ success: true, model: { title: '', theme: {}, slides: [], total: 0 } }));
ipcMain.handle('render-visual', async () => ({ success: false, error: 'disabled in smoke' }));
ipcMain.handle('generate-image', async () => ({ success: false, error: 'disabled in smoke' }));
ipcMain.handle('load-draft', async () => ({ success: true, draft: null }));
ipcMain.handle('save-draft', async () => ({ success: true }));
ipcMain.handle('clear-draft', async () => ({ success: true }));
ipcMain.handle('open-external', async (event, url) => {
  externalCalls.push(String(url));
  return { success: true };
});

app.whenReady().then(async () => {
  // The real app installs the content security policy before its window is
  // created; the smoke test must do the same, otherwise a CSP regression is
  // invisible here and the Electron security warning is the only symptom.
  applyCsp();
  const win = new BrowserWindow({
    width: 1440,
    height: 1000,
    show: false,
    // Mirrors the real main window so a sandbox or CSP regression is caught here.
    webPreferences: { preload: path.join(root, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  const errors = [];
  win.webContents.on('console-message', (event, level, message) => {
    // A CSP violation means the page could not run part of itself, so it is a
    // failure rather than noise to be filtered out.
    if (level >= 2) errors.push(message.slice(0, 200));
  });
  try {
    await win.loadFile(path.join(root, 'src', 'index.html'));
    await sleep(700);

    const homeState = await win.webContents.executeJavaScript(`(() => {
      const card = document.querySelector('#createPanel .brief-card');
      const nudge = document.querySelector('#createPanel .star-nudge');
      const btn = document.querySelector('#createPanel .star-nudge-btn');
      const title = document.querySelector('.app-title');
      const bar = document.querySelector('.app-bar');
      const tabs = document.querySelector('.app-tabs');
      const nudgeRect = nudge ? nudge.getBoundingClientRect() : null;
      const cardRect = card ? card.getBoundingClientRect() : null;
      const titleRect = title ? title.getBoundingClientRect() : null;
      const tabsRect = tabs ? tabs.getBoundingClientRect() : null;
      const btnRect = btn ? btn.getBoundingClientRect() : null;
      return {
        docTitle: document.title,
        brandTitle: title ? title.textContent.trim() : '',
        favicon: document.querySelector('link[rel="icon"]') ? document.querySelector('link[rel="icon"]').getAttribute('href') : '',
        hasNudge: Boolean(nudge),
        nudgeText: nudge ? nudge.textContent.replace(/\\s+/g, ' ').trim() : '',
        nudgeUrl: btn ? btn.dataset.externalUrl : '',
        nudgeInsideCard: Boolean(nudgeRect && cardRect && nudgeRect.left >= cardRect.left - 1 && nudgeRect.right <= cardRect.right + 1),
        nudgeBtnVisible: Boolean(btnRect && btnRect.width > 40 && btnRect.height > 20),
        hasTemplateSelect: Boolean(document.getElementById('templateSelect')),
        hasTemplateOptions: document.getElementById('templateSelect') ? document.getElementById('templateSelect').options.length : 0,
        hasTemplatePptxBtn: Boolean(document.getElementById('templatePptxBtn')),
        hasLanguageSelect: Boolean(document.getElementById('languageSelect')),
        languageValue: document.getElementById('languageSelect') ? document.getElementById('languageSelect').value : '',
        hasDensitySelect: Boolean(document.getElementById('densitySelect')),
        densityValue: document.getElementById('densitySelect') ? document.getElementById('densitySelect').value : '',
        densityOptions: document.getElementById('densitySelect') ? document.getElementById('densitySelect').options.length : 0,
        hasReasoningSelect: Boolean(document.getElementById('reasoningEffort')),
        reasoningValue: document.getElementById('reasoningEffort') ? document.getElementById('reasoningEffort').value : '',
        maxTokensMax: document.getElementById('maxTokens') ? document.getElementById('maxTokens').max : '',
        hasBridge: typeof window.electronAPI === 'object' && window.electronAPI !== null,
        hasPreviewModule: typeof window.SlidePreview === 'object' && window.SlidePreview !== null,
        brandOverlapsTabs: Boolean(titleRect && tabsRect && titleRect.right > tabsRect.left + 1),
        barOverflowX: bar ? bar.scrollWidth - bar.clientWidth : -1
      };
    })()`);

    await win.webContents.executeJavaScript(`(() => {
      const btn = document.querySelector('#createPanel .star-nudge-btn');
      if (btn) btn.click();
      return true;
    })()`);
    await sleep(250);

    await win.webContents.executeJavaScript(`document.querySelector('.app-tabs a[href="#aboutPanel"]').click(), true`);
    await sleep(600);

    const aboutState = await win.webContents.executeJavaScript(`(() => {
      const panel = document.getElementById('aboutPanel');
      const starCard = panel ? panel.querySelector('.about-star-card') : null;
      const starBtn = panel ? panel.querySelector('.about-star-btn') : null;
      const cardRect = starCard ? starCard.getBoundingClientRect() : null;
      const panelRect = panel ? panel.getBoundingClientRect() : null;
      const btnRect = starBtn ? starBtn.getBoundingClientRect() : null;
      return {
        visible: panel ? panel.classList.contains('active') && getComputedStyle(panel).display !== 'none' : false,
        starText: starCard ? starCard.querySelector('h3').textContent : '',
        starUrl: starBtn ? starBtn.dataset.externalUrl : '',
        cardOverflowX: starCard ? starCard.scrollWidth - starCard.clientWidth : -1,
        panelOverflowX: panel ? panel.scrollWidth - panel.clientWidth : -1,
        insidePanel: Boolean(cardRect && panelRect && cardRect.left >= panelRect.left - 1 && cardRect.right <= panelRect.right + 1),
        btnVisible: Boolean(btnRect && btnRect.width > 80 && btnRect.height > 20),
        order: Array.from(panel.querySelectorAll('.about-card')).map((c) => c.className.replace('panel-card ', ''))
      };
    })()`);

    await win.setSize(960, 640);
    await sleep(400);
    const minWidth = await win.webContents.executeJavaScript(`(() => {
      const title = document.querySelector('.app-title');
      const tabs = document.querySelector('.app-tabs');
      const bar = document.querySelector('.app-bar');
      const tr = title.getBoundingClientRect();
      const br = tabs.getBoundingClientRect();
      return {
        brandOverlapsTabs: tr.right > br.left + 1,
        barOverflowX: bar.scrollWidth - bar.clientWidth
      };
    })()`);

    // The narrow breakpoints in styles.css (860 / 720 px) have to work: a
    // 1366x768 laptop at 150% scaling offers about 910 CSS pixels.
    // Back to the home tab first: the workspace is hidden while About is open.
    await win.webContents.executeJavaScript(`(() => {
      const tab = document.querySelector('.app-tabs a[href="#createPanel"]');
      if (tab) tab.click();
      return true;
    })()`);
    await sleep(400);
    await win.setSize(840, 620);
    await sleep(400);
    const narrow = await win.webContents.executeJavaScript(`(() => {
      const workspace = document.querySelector('.workspace');
      const panel = document.querySelector('.brief-panel');
      const canvas = document.querySelector('.canvas-card');
      const canvasRect = canvas ? canvas.getBoundingClientRect() : null;
      return {
        barOverflowX: document.querySelector('.app-bar').scrollWidth - document.querySelector('.app-bar').clientWidth,
        workspaceOverflowX: workspace ? workspace.scrollWidth - workspace.clientWidth : -1,
        panelOverflowX: panel ? panel.scrollWidth - panel.clientWidth : -1,
        // In the stacked layout the canvas sits below the brief panel and is
        // reached by scrolling, so it must keep a real height.
        canvasHeight: canvasRect ? Math.round(canvasRect.height) : 0,
        workspaceScrollable: Boolean(workspace && workspace.scrollHeight > workspace.clientHeight + 1)
      };
    })()`);

    await win.setSize(720, 560);
    await sleep(400);
    const narrowest = await win.webContents.executeJavaScript(`(() => {
      const bar = document.querySelector('.app-bar');
      const workspace = document.querySelector('.workspace');
      return {
        barOverflowX: bar ? bar.scrollWidth - bar.clientWidth : -1,
        workspaceOverflowX: workspace ? workspace.scrollWidth - workspace.clientWidth : -1
      };
    })()`);

    await win.setSize(1440, 1000);
    await sleep(300);

    await win.webContents.executeJavaScript(`(() => {
      const btn = document.querySelector('#aboutPanel .about-star-btn');
      if (btn) btn.click();
      return true;
    })()`);
    await sleep(250);

    const failures = [];
    if (homeState.brandTitle !== 'Booming AI PPT 生成器') failures.push('brand title');
    if (!homeState.hasTemplateSelect || homeState.hasTemplateOptions < 3 || !homeState.hasTemplatePptxBtn) failures.push('template controls');
    if (!homeState.hasLanguageSelect || homeState.languageValue !== 'zh') failures.push('language select');
    if (!homeState.hasDensitySelect || homeState.densityValue !== 'standard' || homeState.densityOptions !== 3) {
      failures.push('content density select');
    }
    if (!homeState.hasReasoningSelect || homeState.reasoningValue !== 'none') failures.push('reasoning effort select');
    if (homeState.maxTokensMax !== '32000') failures.push('maxTokens upper bound');
    if (!homeState.hasBridge) failures.push('preload bridge missing');
    if (!homeState.hasPreviewModule) failures.push('preview module missing');
    if (!homeState.hasNudge || homeState.nudgeUrl !== 'https://github.com/fogyisland/createPPT') failures.push('home star nudge');
    if (homeState.brandOverlapsTabs || homeState.barOverflowX > 0) failures.push('header layout');
    if (!aboutState.visible || aboutState.starUrl !== 'https://github.com/fogyisland/createPPT') failures.push('about star card');
    if (aboutState.cardOverflowX > 0 || aboutState.panelOverflowX > 0) failures.push('about overflow');
    if (minWidth.brandOverlapsTabs || minWidth.barOverflowX > 0) failures.push('min width header');
    if (narrow.barOverflowX > 0 || narrow.workspaceOverflowX > 0 || narrow.panelOverflowX > 0
      || narrow.canvasHeight < 400 || !narrow.workspaceScrollable) {
      failures.push(`narrow layout (840px): ${JSON.stringify(narrow)}`);
    }
    if (narrowest.barOverflowX > 0 || narrowest.workspaceOverflowX > 0) {
      failures.push(`narrowest layout (720px): ${JSON.stringify(narrowest)}`);
    }
    if (externalCalls.length < 2 || externalCalls.some((url) => url !== 'https://github.com/fogyisland/createPPT')) failures.push('external calls');
    if (errors.length > 0) failures.push(`console errors: ${errors.join(' | ')}`);

    console.log('HOME_STATE', JSON.stringify(homeState));
    console.log('ABOUT_STATE', JSON.stringify(aboutState));
    console.log('MIN_WIDTH', JSON.stringify(minWidth));
    console.log('NARROW_STATE', JSON.stringify(narrow));
    console.log('NARROWEST_STATE', JSON.stringify(narrowest));
    console.log('EXTERNAL_CALLS', JSON.stringify(externalCalls));
    if (failures.length > 0) {
      console.error('SMOKE_FAILED', failures.join('; '));
      app.exit(1);
      return;
    }
    console.log('SMOKE_OK');
    app.exit(0);
  } catch (err) {
    console.error('SMOKE_FAILED', err);
    app.exit(1);
  }
});

setTimeout(() => {
  console.error('SMOKE_TIMEOUT');
  app.exit(2);
}, 30000);
