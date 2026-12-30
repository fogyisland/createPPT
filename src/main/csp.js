const { session } = require('electron');

// No page in this app contains an inline <script>, so script-src does not
// need 'unsafe-inline' — dropping it means an injected markup payload can
// never run a handler. style-src keeps 'unsafe-inline' because the renderer
// writes inline style attributes (progress bar widths, per-slide colours).
const CSP_POLICY = [
  "default-src 'self'; ",
  "script-src 'self'; ",
  "style-src 'self' 'unsafe-inline'; ",
  "img-src 'self' data: https:; ",
  "font-src 'self' data:; ",
  "connect-src 'self' https:;"
].join('');

function applyCsp() {
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [CSP_POLICY]
      }
    });
  });
}

module.exports = { applyCsp };