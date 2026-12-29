import { describe, it, expect, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import { createUpdater, DEFAULT_CHANNEL } from '../src/main/updater.js';

function makeFakeUpdater() {
  const emitter = new EventEmitter();
  const fake = Object.assign(emitter, {
    autoDownload: false,
    autoInstallOnAppQuit: false,
    checkForUpdatesAndNotify: vi.fn().mockResolvedValue(null),
    quitAndInstall: vi.fn()
  });
  return fake;
}

function makeLogger() {
  return { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
}

describe('auto updater', () => {
  it('stays disabled in development builds', async () => {
    const updater = createUpdater({ app: { isPackaged: false }, logger: makeLogger() });
    expect(updater.enabled).toBe(false);
    expect(updater.status()).toBe('disabled');
    const result = await updater.check();
    expect(result).toMatchObject({ success: false, skipped: true });
  });

  it('degrades gracefully when electron-updater fails to load', async () => {
    const logger = makeLogger();
    const updater = createUpdater({
      app: { isPackaged: true },
      logger,
      loadModule: () => { throw new Error('module missing'); }
    });
    expect(updater.enabled).toBe(false);
    expect(logger.warn).toHaveBeenCalled();
    expect(await updater.check()).toMatchObject({ success: false, skipped: true });
  });

  it('wires events and checks for updates in packaged builds', async () => {
    const fake = makeFakeUpdater();
    const logger = makeLogger();
    const updater = createUpdater({
      app: { isPackaged: true },
      logger,
      loadModule: () => ({ autoUpdater: fake }),
      env: {}
    });
    expect(updater.enabled).toBe(true);
    expect(fake.autoDownload).toBe(true);
    expect(fake.autoInstallOnAppQuit).toBe(true);
    expect(fake.channel).toBe(DEFAULT_CHANNEL);

    const result = await updater.check();
    expect(result.success).toBe(true);
    expect(fake.checkForUpdatesAndNotify).toHaveBeenCalledTimes(1);

    fake.emit('checking-for-update');
    expect(updater.status()).toBe('checking');
    fake.emit('update-available', { version: '1.2.3' });
    expect(updater.status()).toBe('available');
    fake.emit('download-progress', { percent: 50 });
    expect(updater.status()).toBe('downloading');
    fake.emit('update-not-available');
    expect(updater.status()).toBe('idle');
    fake.emit('error', new Error('offline'));
    expect(updater.status()).toBe('error');
    expect(logger.warn).toHaveBeenCalled();
  });

  it('asks before restarting and installs on confirmation', async () => {
    const fake = makeFakeUpdater();
    const dialog = { showMessageBox: vi.fn().mockResolvedValue({ response: 0 }) };
    const updater = createUpdater({
      app: { isPackaged: true },
      logger: makeLogger(),
      dialog,
      loadModule: () => ({ autoUpdater: fake }),
      env: {}
    });
    fake.emit('update-downloaded', { version: '2.0.0' });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(dialog.showMessageBox).toHaveBeenCalledTimes(1);
    expect(fake.quitAndInstall).toHaveBeenCalledWith(false, true);
    expect(updater.status()).toBe('downloaded');
  });

  it('skips installation when the user chooses later', async () => {
    const fake = makeFakeUpdater();
    const dialog = { showMessageBox: vi.fn().mockResolvedValue({ response: 1 }) };
    createUpdater({
      app: { isPackaged: true },
      logger: makeLogger(),
      dialog,
      loadModule: () => ({ autoUpdater: fake }),
      env: {}
    });
    fake.emit('update-downloaded', { version: '2.0.0' });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(fake.quitAndInstall).not.toHaveBeenCalled();
  });

  it('reports check failures without throwing', async () => {
    const fake = makeFakeUpdater();
    fake.checkForUpdatesAndNotify = vi.fn().mockRejectedValue(new Error('network down'));
    const updater = createUpdater({
      app: { isPackaged: true },
      logger: makeLogger(),
      loadModule: () => ({ autoUpdater: fake }),
      env: {}
    });
    const result = await updater.check();
    expect(result).toEqual({ success: false, error: 'network down' });
    expect(updater.status()).toBe('error');
  });

  it('can be disabled by environment variable', async () => {
    const updater = createUpdater({
      app: { isPackaged: true },
      logger: makeLogger(),
      env: { CREATEPPT_DISABLE_UPDATER: '1' }
    });
    expect(updater.enabled).toBe(false);
  });
});
