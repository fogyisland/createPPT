const { app, BrowserWindow, screen, dialog } = require('electron');
const fs = require('fs');
const path = require('path');
const { applyCsp } = require('./src/main/csp');
const { register: registerIpcHandlers } = require('./src/main/ipc-handlers');
const { disposeVisualRenderer } = require('./src/main/visual-renderer');
const { disposeExportWindow } = require('./src/main/export-service');
const { createLogger } = require('./src/main/logger');
const {
  DEFAULT_WINDOW, loadWindowState, saveWindowState, fitWindowState, captureWindowState
} = require('./src/main/window-state');
const { createUpdater } = require('./src/main/updater');

let mainWindow = null;
let splashWindow = null;
let splashShownAt = 0;
let logger = null;
let updater = null;
let windowStatePath = '';

const SPLASH_SIZE = { width: 480, height: 340 };
const SPLASH_MIN_MS = 1100;

function rendererUrl() {
  return path.join(__dirname, 'src', 'index.html');
}

function splashUrl() {
  return path.join(__dirname, 'src', 'splash.html');
}

function closeSplashWindow() {
  if (splashWindow && !splashWindow.isDestroyed()) splashWindow.close();
  splashWindow = null;
  splashShownAt = 0;
}

function showSplashScreen() {
  if (splashWindow && !splashWindow.isDestroyed()) return Promise.resolve(splashWindow);
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve(splashWindow);
    };
    const splash = new BrowserWindow({
      width: SPLASH_SIZE.width,
      height: SPLASH_SIZE.height,
      frame: false,
      transparent: true,
      resizable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      show: false,
      hasShadow: false,
      backgroundColor: '#00000000',
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    });
    splashWindow = splash;
    const fallbackTimer = setTimeout(() => {
      if (!splash.isDestroyed() && splashShownAt === 0) {
        splashShownAt = Date.now();
        splash.show();
      }
      finish();
    }, 500);
    splash.once('ready-to-show', () => {
      clearTimeout(fallbackTimer);
      if (splash.isDestroyed()) {
        finish();
        return;
      }
      splashShownAt = Date.now();
      splash.show();
      finish();
    });
    splash.on('closed', () => {
      clearTimeout(fallbackTimer);
      if (splashWindow === splash) {
        splashWindow = null;
        splashShownAt = 0;
      }
      finish();
    });
    splash.loadFile(splashUrl()).catch((err) => {
      clearTimeout(fallbackTimer);
      logger?.error('加载启动画面失败:', err.message || err);
      closeSplashWindow();
      finish();
    });
  });
}

function revealMainWindow(win, { maximize = false } = {}) {
  if (!win || win.isDestroyed() || win.__revealed) return;
  win.__revealed = true;
  const isSplashVisible = Boolean(splashWindow && splashShownAt > 0 && !splashWindow.isDestroyed());
  const elapsed = splashShownAt > 0 ? Date.now() - splashShownAt : SPLASH_MIN_MS;
  const wait = isSplashVisible ? Math.max(0, SPLASH_MIN_MS - elapsed) : 0;
  setTimeout(() => {
    closeSplashWindow();
    if (!win || win.isDestroyed()) return;
    // Maximize only after show() so Electron on Windows never reveals the
    // main window prematurely while splash is still supposed to be on top.
    win.show();
    if (maximize) win.maximize();
    win.focus();
  }, wait);
}

function saveCurrentWindowState() {
  if (!mainWindow || !windowStatePath) return;
  try {
    saveWindowState(windowStatePath, captureWindowState(mainWindow), fs);
  } catch (err) {
    logger?.error('保存窗口状态失败:', err.message || err);
  }
}

async function createWindow({ withSplash = false } = {}) {
  const stored = loadWindowState(windowStatePath, fs);
  const displays = screen.getAllDisplays().map((display) => display.workArea);
  const state = fitWindowState(stored, displays, DEFAULT_WINDOW);
  if (withSplash) await showSplashScreen();
  const win = new BrowserWindow({
    x: state.x,
    y: state.y,
    width: state.width,
    height: state.height,
    minWidth: DEFAULT_WINDOW.minWidth,
    minHeight: DEFAULT_WINDOW.minHeight,
    title: 'Booming AI PPT 生成器',
    icon: path.join(__dirname, 'src', 'assets', 'app-icon.png'),
    backgroundColor: '#ECEFF3',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  mainWindow = win;
  const shouldMaximize = Boolean(state.isMaximized);

  win.on('close', saveCurrentWindowState);
  win.once('ready-to-show', () => revealMainWindow(win, { maximize: shouldMaximize }));
  win.loadFile(rendererUrl()).catch((err) => {
    logger?.error('加载主界面失败:', err.message || err);
    revealMainWindow(win, { maximize: shouldMaximize });
  });
  win.on('closed', () => {
    // The hidden visual-renderer worker is a BrowserWindow too; destroy it so
    // closing the main window actually ends the app.
    closeSplashWindow();
    disposeVisualRenderer();
    disposeExportWindow();
    if (mainWindow === win) mainWindow = null;
  });
}

function focusMainWindow() {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  if (!mainWindow.isVisible()) mainWindow.show();
  mainWindow.focus();
}

function setupLogging() {
  const logFile = path.join(app.getPath('userData'), 'logs', 'main.log');
  try {
    logger = createLogger({ filePath: logFile });
  } catch (err) {
    console.error('Failed to initialise file logger:', err.message || err);
    logger = null;
  }
  if (logger) {
    logger.info(`启动 ${app.getName()} ${app.getVersion()} (${process.platform}/${process.arch})`);
  }
  process.on('uncaughtException', (err) => {
    logger?.error('uncaughtException:', err);
    console.error('uncaughtException:', err);
  });
  process.on('unhandledRejection', (reason) => {
    logger?.error('unhandledRejection:', reason);
  });
}

function startAutoUpdater() {
  updater = createUpdater({ app, logger, dialog });
  if (!updater.enabled) return;
  updater.check().catch((err) => logger?.error('自动更新检查异常:', err.message || err));
}

async function bootstrap() {
  windowStatePath = path.join(app.getPath('userData'), 'window-state.json');
  setupLogging();
  applyCsp();
  registerIpcHandlers(() => mainWindow);
  await createWindow({ withSplash: true });
  startAutoUpdater();
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) {
      createWindow();
      return;
    }
    focusMainWindow();
  });

  app.whenReady().then(bootstrap).catch((err) => {
    logger?.error('启动失败:', err);
    console.error('Bootstrap failed:', err);
  });

  app.on('before-quit', () => {
    closeSplashWindow();
    disposeVisualRenderer();
    disposeExportWindow();
    updater?.dispose?.();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
}
