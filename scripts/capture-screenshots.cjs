// Captures the four README screenshots into docs/screenshots/.
//
// The README asks contributors to add real interface screenshots; this script
// produces them from the running app so the documentation cannot drift from
// the UI. The preview model is built with the real main-process modules, so
// the editor screenshot shows the actual 16:9 slide preview.
//
// Run: npx electron scripts/capture-screenshots.cjs
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'docs', 'screenshots');
const WIDTH = 1440;
const HEIGHT = 900;

const { buildPreviewModel } = require(path.join(root, 'src', 'main', 'slide-preview.js'));

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const SAMPLE_DECK = {
  title: 'AI 驱动的研发效能跃迁',
  outline: [
    { page: 1, title: 'AI 驱动的研发效能跃迁', summary: '从工具试点到规模化交付', content: [], notes: '' },
    { page: 2, title: '目录', summary: '', content: [], notes: '' },
    {
      page: 3,
      title: '重复劳动正在吃掉 40% 的研发时间',
      summary: '样板代码、查文档与调试占用了工程师近一半的工作时间',
      content: ['样板代码与脚手架占 18%', '文档检索与上下文同步占 12%', '线上问题定位占 10%'],
      notes: ''
    },
    {
      page: 4,
      title: '三个阶段把试点变成规模化交付',
      summary: '工具采纳、流程嵌入与度量闭环缺一不可',
      content: ['工具采纳：统一入口、统一鉴权', '流程嵌入：把 AI 放进既有流水线', '度量闭环：用交付指标反哺'],
      notes: ''
    }
  ]
};

ipcMain.handle('get-settings', () => ({
  apiEndpoint: 'https://api.minimax.chat/v1/text/chatcompletion_v2',
  modelName: 'MiniMax-Text-01',
  apiKey: '',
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
  { id: 'academic', name: '学术答辩汇报', description: '北欧灰配色，适合论文答辩。', themeId: 'nordic', direction: 'academic', pages: 14 },
  { id: 'executive', name: '经营决策汇报', description: '沉稳藏青，面向管理层。', themeId: 'navy', direction: 'executive', pages: 12 }
]));
ipcMain.handle('preview-model', async () => ({
  success: true,
  model: buildPreviewModel({ content: SAMPLE_DECK, themeId: 'corporate', topic: 'AI 驱动的研发效能跃迁', language: 'zh' })
}));
ipcMain.handle('render-visual', async () => ({ success: false, error: 'not needed for screenshots' }));
ipcMain.handle('generate-image', async () => ({ success: false, error: 'not needed for screenshots' }));
ipcMain.handle('load-draft', async () => ({
  success: true,
  draft: {
    content: SAMPLE_DECK,
    images: {},
    imageMeta: {},
    themeId: 'corporate',
    topic: 'AI 驱动的研发效能跃迁',
    direction: 'auto',
    language: 'zh',
    // A fixed timestamp keeps the "草稿已自动保存" banner reproducible, so
    // re-running the script produces the same file.
    savedAt: Date.UTC(2026, 0, 1, 9, 0, 0)
  }
}));
ipcMain.handle('save-draft', async () => ({ success: true }));
ipcMain.handle('clear-draft', async () => ({ success: true }));
ipcMain.handle('open-external', async () => ({ success: true }));
ipcMain.handle('import-outline', async () => ({ success: true, fileName: 'sample.json', content: SAMPLE_DECK }));

// Runs a snippet in the renderer and reports a failure instead of leaving an
// unhandled rejection behind.
async function run(win, script, label) {
  try {
    await win.webContents.executeJavaScript(script);
    return true;
  } catch (err) {
    console.error(`[error] ${label}: ${err.message || err}`);
    return false;
  }
}

async function capture(win, fileName) {
  const [width, height] = win.getContentSize();
  const image = await win.webContents.capturePage({ x: 0, y: 0, width, height });
  const target = path.join(outDir, fileName);
  fs.writeFileSync(target, image.toPNG());
  console.log(`[ok] ${fileName} (${fs.statSync(target).size} bytes)`);
}

async function openWindow() {
  const win = new BrowserWindow({
    width: WIDTH,
    height: HEIGHT,
    useContentSize: true,
    // The window has to be on screen: a hidden window is not composited, so
    // parts that JavaScript painted would be missing from the capture.
    show: true,
    backgroundColor: '#ECEFF3',
    webPreferences: {
      preload: path.join(root, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      paintWhenInitiallyHidden: true
    }
  });
  await win.loadFile(path.join(root, 'src', 'index.html'));
  await sleep(1400);
  return win;
}

app.whenReady().then(async () => {
  fs.mkdirSync(outDir, { recursive: true });

  // The three static views share one window; the editor needs a window of its
  // own because reloading a window invalidates its capture surface.
  const shell = await openWindow();
  await capture(shell, 'home.png');
  await run(shell, `document.querySelector('.app-tabs a[href="#settingsPanel"]').click(), true`, 'settings tab');
  await sleep(800);
  await capture(shell, 'settings.png');
  await run(shell, `document.querySelector('.app-tabs a[href="#aboutPanel"]').click(), true`, 'about tab');
  await sleep(800);
  await capture(shell, 'about.png');
  await run(shell, `document.querySelector('.app-tabs a[href="#helpPanel"]').click(), true`, 'help tab');
  await sleep(800);
  await capture(shell, 'help.png');

  // The editor needs a window of its own: reloading a window invalidates its
  // capture surface, and Electron 28 fails a fresh loadFile() right after a
  // hidden window was destroyed.
  const editor = await openWindow();
  // The editor shows the time of the last autosave, so the clock is frozen to
  // keep the screenshot reproducible.
  await run(editor, `(() => {
    const FIXED = Date.UTC(2026, 0, 1, 9, 0, 0);
    const FrozenDate = class extends Date {
      constructor(...args) {
        super(...(args.length ? args : [FIXED]));
      }
      static now() { return FIXED; }
    };
    window.Date = FrozenDate;
    return true;
  })()`, 'freeze clock');
  await run(editor, `(() => {
    const btn = document.getElementById('restoreDraftBtn');
    if (!btn) return false;
    btn.click();
    return true;
  })()`, 'restore draft');
  await sleep(2000);
  await capture(editor, 'editor.png');
  editor.destroy();
  shell.destroy();

  app.exit(0);
});
