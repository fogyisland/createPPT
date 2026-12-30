// The main-process modules log through src/main/log.js so that a packaged
// build leaves a diagnostic trail. Until the file logger is registered the
// messages must still reach the console, otherwise a failure during startup
// would disappear.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { log, setLogger, getLogger } from '../src/main/log.js';

describe('main process log', () => {
  afterEach(() => {
    setLogger(null);
    vi.restoreAllMocks();
  });

  it('falls back to the console before a file logger is registered', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    log.info('启动中');
    log.warn('有点问题');
    expect(info).toHaveBeenCalledWith('启动中');
    expect(warn).toHaveBeenCalledWith('有点问题');
  });

  it('writes to the registered logger instead of the console', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    setLogger(logger);
    expect(getLogger()).toBe(logger);
    log.warn('磁盘写入失败');
    expect(logger.warn).toHaveBeenCalledWith('磁盘写入失败');
    expect(warn).not.toHaveBeenCalled();
  });

  it('goes back to the console when the logger is removed', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    setLogger({ info: vi.fn(), warn: vi.fn(), error: vi.fn() });
    setLogger(null);
    expect(getLogger()).toBeNull();
    log.warn('文件日志不可用');
    expect(warn).toHaveBeenCalledWith('文件日志不可用');
  });

  it('never throws when the logger is missing a level', () => {
    setLogger({ info: vi.fn() });
    expect(() => log.error('出错了')).not.toThrow();
  });
});
