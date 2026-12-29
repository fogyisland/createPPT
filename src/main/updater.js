// Auto-update wiring (electron-updater). The dependency is loaded lazily and
// only in packaged builds: dev runs and test environments never touch it, and a
// missing/broken updater module degrades to "updates disabled" with a log line.
const DEFAULT_CHANNEL = 'latest';

function createUpdater({
  app, logger, dialog, loadModule, env = process.env
} = {}) {
  const isPackaged = Boolean(app && typeof app.isPackaged === 'boolean' && app.isPackaged);
  const disabledByEnv = env && env.CREATEPPT_DISABLE_UPDATER === '1';
  const disabled = (reason) => ({
    enabled: false,
    status: () => 'disabled',
    check: async () => ({ success: false, skipped: true, reason }),
    dispose: () => {}
  });
  if (!isPackaged) return disabled('开发模式不检查更新');
  if (disabledByEnv) return disabled('已通过环境变量禁用更新');

  let autoUpdater = null;
  try {
    const loader = loadModule || (() => require('electron-updater'));
    const mod = loader();
    autoUpdater = mod && (mod.autoUpdater || mod);
    if (!autoUpdater || typeof autoUpdater.on !== 'function') {
      throw new Error('electron-updater 未导出 autoUpdater');
    }
  } catch (err) {
    logger?.warn?.('自动更新不可用:', err.message || err);
    return disabled('自动更新组件不可用');
  }

  let currentStatus = 'idle';
  const setStatus = (next) => { currentStatus = next; };

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  if (!autoUpdater.channel) autoUpdater.channel = DEFAULT_CHANNEL;
  autoUpdater.logger = {
    info: (message) => logger?.info?.(`updater: ${message}`),
    warn: (message) => logger?.warn?.(`updater: ${message}`),
    error: (message) => logger?.error?.(`updater: ${message}`),
    debug: (message) => logger?.info?.(`updater: ${message}`)
  };

  async function promptRestart(info) {
    if (!dialog || typeof dialog.showMessageBox !== 'function') return;
    try {
      const version = info && info.version ? ` v${info.version}` : '';
      const { response } = await dialog.showMessageBox({
        type: 'info',
        title: '发现新版本',
        message: `新版本${version} 已下载完成`,
        detail: '重启应用即可完成安装，当前未保存的修改会保留在本地草稿中。',
        buttons: ['立即重启安装', '稍后'],
        defaultId: 0,
        cancelId: 1
      });
      if (response === 0 && typeof autoUpdater.quitAndInstall === 'function') {
        autoUpdater.quitAndInstall(false, true);
      }
    } catch (err) {
      logger?.warn?.('更新重启提示失败:', err.message || err);
    }
  }

  autoUpdater.on('checking-for-update', () => {
    setStatus('checking');
    logger?.info?.('正在检查更新');
  });
  autoUpdater.on('update-available', (info) => {
    setStatus('available');
    logger?.info?.('发现新版本:', info && info.version ? info.version : '未知版本');
  });
  autoUpdater.on('update-not-available', () => {
    setStatus('idle');
    logger?.info?.('当前已是最新版本');
  });
  autoUpdater.on('download-progress', (progress) => {
    setStatus('downloading');
    const percent = progress && Number.isFinite(progress.percent) ? Math.round(progress.percent) : null;
    if (percent !== null && percent % 25 < 2) logger?.info?.(`更新下载进度 ${percent}%`);
  });
  autoUpdater.on('update-downloaded', (info) => {
    setStatus('downloaded');
    logger?.info?.('更新已下载，等待重启安装');
    promptRestart(info).catch((err) => logger?.warn?.('更新重启提示异常:', err.message || err));
  });
  autoUpdater.on('error', (err) => {
    setStatus('error');
    logger?.warn?.('更新检查失败:', err && (err.message || err));
  });

  async function check() {
    try {
      if (typeof autoUpdater.checkForUpdatesAndNotify === 'function') {
        await autoUpdater.checkForUpdatesAndNotify();
      } else if (typeof autoUpdater.checkForUpdates === 'function') {
        await autoUpdater.checkForUpdates();
      } else {
        throw new Error('autoUpdater 缺少检查更新方法');
      }
      return { success: true, status: currentStatus };
    } catch (err) {
      setStatus('error');
      logger?.warn?.('检查更新失败:', err.message || err);
      return { success: false, error: err.message || String(err) };
    }
  }

  function dispose() {
    try {
      if (typeof autoUpdater.removeAllListeners === 'function') autoUpdater.removeAllListeners();
    } catch (err) {
      logger?.warn?.('清理更新监听失败:', err.message || err);
    }
  }

  return { enabled: true, status: () => currentStatus, check, dispose };
}

module.exports = { createUpdater, DEFAULT_CHANNEL };
