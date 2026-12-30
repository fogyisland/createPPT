// Helpers for comparing the file:// URLs Electron reports back to the ones it
// was asked to load.
//
// Electron 28 reports a loaded file URL with Windows backslashes while
// pathToFileURL() produces forward slashes, and the scheme separator can be
// written with one, two or three slashes. Everything is normalised to the
// same canonical form before it is compared.
const { pathToFileURL } = require('url');

const SCHEME_RE = /^[a-z][a-z0-9+.-]*:/i;
// A Windows drive letter looks like a URL scheme, so it is checked first.
const DRIVE_RE = /^[a-z]:[\\/]/i;

function normalizeFileUrl(value) {
  let raw = String(value || '').split('#')[0].split('?')[0];
  try {
    raw = decodeURIComponent(raw);
  } catch {
    // A malformed escape sequence is not worth failing over: the raw form is
    // still compared, it simply will not match a well-formed URL.
    raw = String(value || '').split('#')[0].split('?')[0];
  }
  const slashed = raw.replace(/\\/g, '/');
  if (DRIVE_RE.test(slashed) || !SCHEME_RE.test(slashed)) {
    // A plain filesystem path: treat it as a file:// URL of the same location.
    return `file:///${slashed.replace(/^\/+/, '')}`.toLowerCase();
  }
  // file:/C:/x, file:///C:/x and file:\\C:\\x all name the same file.
  return slashed.replace(/^file:\/+/i, 'file:///').toLowerCase();
}

// True when both URLs point at the same file on disk.
function isSameFileUrl(candidate, target) {
  if (!candidate || !target) return false;
  return normalizeFileUrl(candidate) === normalizeFileUrl(target);
}

// The normalised URL of a file on disk, for use as an allow-list entry.
function fileUrlOf(filePath) {
  return normalizeFileUrl(pathToFileURL(filePath).href);
}

module.exports = {
  normalizeFileUrl,
  isSameFileUrl,
  fileUrlOf
};
