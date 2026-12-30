// Process-wide log entry point for the Electron main process.
//
// The file logger is created once the app is ready (main.js), but modules are
// loaded before that and may report a problem while the app is still starting
// up. Until the file logger is registered the messages go to the console, so
// nothing is ever lost: a packaged build has no console, which is exactly why
// the file logger exists.
//
// Every module logs through here instead of calling console.* directly, so a
// packaged Windows build leaves a diagnostic trail in <userData>/logs/main.log.
let fileLogger = null;

function setLogger(logger) {
  fileLogger = logger || null;
}

function getLogger() {
  return fileLogger;
}

function write(level, parts) {
  if (fileLogger && typeof fileLogger[level] === 'function') {
    // The file logger mirrors to the console on its own.
    fileLogger[level](...parts);
    return;
  }
  // A logger without this level (or none at all) must not swallow the message.
  const fallback = console[level] || console.log;
  fallback(...parts);
}

const log = {
  info: (...parts) => write('info', parts),
  warn: (...parts) => write('warn', parts),
  error: (...parts) => write('error', parts)
};

module.exports = { log, setLogger, getLogger };
