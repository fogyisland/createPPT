const { session } = require('electron');

const CSP_POLICY = [
  "default-src 'self'; ",
  "script-src 'self' 'unsafe-inline'; ",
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