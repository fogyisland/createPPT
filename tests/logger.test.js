import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createLogger, formatLine, toText } from '../src/main/logger.js';

function makeTempLog(maxBytes) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ppt-log-'));
  const filePath = path.join(dir, 'logs', 'main.log');
  const logger = createLogger({
    filePath,
    maxBytes,
    mirror: { info() {}, warn() {}, error() {} },
    now: () => new Date('2026-01-02T03:04:05.000Z')
  });
  return { dir, filePath, logger };
}

describe('file logger', () => {
  it('creates the directory and appends timestamped lines', () => {
    const { dir, filePath, logger } = makeTempLog(1024 * 1024);
    try {
      logger.info('启动完成', { pages: 8 });
      logger.warn('低风险');
      logger.error(new Error('boom'));
      const content = fs.readFileSync(filePath, 'utf8');
      const lines = content.trim().split('\n');
      expect(lines[0]).toBe('[2026-01-02T03:04:05.000Z] [INFO] 启动完成 {"pages":8}');
      expect(lines[1]).toBe('[2026-01-02T03:04:05.000Z] [WARN] 低风险');
      expect(content).toContain('[ERROR]');
      expect(content).toContain('boom');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('rotates the log file to .old once it exceeds maxBytes', () => {
    const { dir, filePath, logger } = makeTempLog(120);
    try {
      for (let i = 0; i < 6; i += 1) logger.info(`line ${i} with enough text to overflow the limit`);
      expect(fs.existsSync(`${filePath}.old`)).toBe(true);
      expect(fs.statSync(filePath).size).toBeLessThan(600);
      expect(fs.readFileSync(`${filePath}.old`, 'utf8')).toContain('overflow the limit');
      expect(fs.readFileSync(filePath, 'utf8')).toContain('overflow the limit');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('never throws when the file system rejects writes', () => {
    const mirror = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const logger = createLogger({
      filePath: 'Z:/definitely-missing/main.log',
      mirror,
      fsImpl: {
        mkdirSync: () => { throw new Error('disk full'); },
        appendFileSync: () => { throw new Error('disk full'); },
        statSync: () => { throw new Error('missing'); },
        existsSync: () => false
      }
    });
    expect(() => logger.info('still alive')).not.toThrow();
    expect(mirror.info).toHaveBeenCalledWith('still alive');
    expect(mirror.error).toHaveBeenCalled();
  });

  it('requires a log file path', () => {
    expect(() => createLogger({})).toThrow('logger 缺少日志文件路径');
  });

  it('formats helper values', () => {
    expect(toText(undefined)).toBe('');
    expect(toText('text')).toBe('text');
    expect(toText({ a: 1 })).toBe('{"a":1}');
    expect(formatLine('info', ['hi'], new Date('2026-01-01T00:00:00.000Z'))).toBe('[2026-01-01T00:00:00.000Z] [INFO] hi\n');
  });
});
