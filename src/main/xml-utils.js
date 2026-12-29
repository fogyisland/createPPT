// Shared helpers for the lightweight Office / PDF text extractors.

function decodeXmlEntities(text) {
  return String(text || '')
    .replace(/&#x([0-9a-fA-F]+);/g, (match, hex) => safeCodePoint(parseInt(hex, 16), match))
    .replace(/&#(\d+);/g, (match, dec) => safeCodePoint(Number(dec), match))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function safeCodePoint(code, fallback) {
  if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return fallback;
  try {
    return String.fromCodePoint(code);
  } catch {
    return fallback;
  }
}

function stripControlChars(text) {
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    out += code === 9 || code === 10 || code === 13 || code >= 32 ? text[i] : ' ';
  }
  return out;
}

function normalizeExtractedText(raw) {
  const text = stripControlChars(String(raw || '').replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' '));
  const lines = text.split('\n').map((line) => line.replace(/[ \t]+$/g, '').replace(/^\s+$/g, ''));
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

module.exports = { decodeXmlEntities, normalizeExtractedText };
