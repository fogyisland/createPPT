// Minimal append-only file logger for the Electron main process. One file
// (default <userData>/logs/main.log) with a size-based rotation to *.old, so
// packaged builds leave a diagnostic trail without pulling in a log library.
const fsDefault = require('fs');
const path = require('path');

function toText(value) {
  if (value instanceof Error) return value.stack || value.message || String(value);
  if (typeof value === 'string') return value;
  if (value === undefined) return '';
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function formatLine(level, parts, date) {
  const timestamp = (date instanceof Date ? date : new Date()).toISOString();
  return `[${timestamp}] [${String(level).toUpperCase()}] ${parts.join(' ')}\n`;
}

function createLogger({
  filePath, fsImpl = fsDefault, maxBytes = 2 * 1024 * 1024, now = () => new Date(), mirror = console
} = {}) {
  if (!filePath) throw new Error('logger 缺少日志文件路径');

  function rotateIfNeeded() {
    let stat;
    try {
      stat = fsImpl.statSync(filePath);
    } catch {
      return;
    }
    if (stat.size < maxBytes) return;
    const backup = `${filePath}.old`;
    try {
      if (fsImpl.existsSync(backup)) fsImpl.rmSync(backup, { force: true });
      fsImpl.renameSync(filePath, backup);
    } catch (err) {
      mirror?.warn?.('日志轮转失败:', err.message || err);
    }
  }

  function write(level, parts) {
    const text = formatLine(level, parts.map(toText).filter((part) => part !== ''), now());
    try {
      fsImpl.mkdirSync(path.dirname(filePath), { recursive: true });
      rotateIfNeeded();
      fsImpl.appendFileSync(filePath, text, 'utf8');
    } catch (err) {
      mirror?.error?.('写入日志文件失败:', err.message || err);
    }
    mirror?.[level]?.(...parts);
  }

  return {
    filePath,
    info: (...parts) => write('info', parts),
    warn: (...parts) => write('warn', parts),
    error: (...parts) => write('error', parts)
  };
}

module.exports = { createLogger, formatLine, toText };
