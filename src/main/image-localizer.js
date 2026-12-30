// Cloud image gateways usually answer with a temporary https URL. The draft
// store and the exporter need the pixels to survive a gateway URL expiring, so
// remote illustrations are downloaded and re-encoded as local JPEG data URLs.
// Electron's nativeImage does the decoding/resizing without extra dependencies.
const { log } = require('./log');
const { CANVAS_ASPECT } = require('./visual-art');
const DEFAULT_TIMEOUT_MS = 30000;
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_EDGE = 1024;
const JPEG_QUALITY = 88;
const REMOTE_RE = /^https?:\/\//i;

function isRemoteImageUrl(value) {
  return REMOTE_RE.test(String(value || '').trim());
}

async function downloadImageBuffer(url, options = {}) {
  const {
    fetchImpl = fetch,
    signal,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    maxBytes = MAX_IMAGE_BYTES
  } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onExternalAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', onExternalAbort, { once: true });
  }
  try {
    const response = await fetchImpl(url, { method: 'GET', signal: controller.signal, redirect: 'follow' });
    if (!response.ok) throw new Error(`图片下载失败 HTTP ${response.status}`);
    const declared = Number(response.headers && typeof response.headers.get === 'function'
      ? response.headers.get('content-length')
      : 0);
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new Error(`图片过大（${declared} 字节）`);
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.byteLength === 0) throw new Error('图片内容为空');
    if (buffer.byteLength > maxBytes) throw new Error(`图片过大（${buffer.byteLength} 字节）`);
    return buffer;
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onExternalAbort);
  }
}

function scaledSize(size, maxEdge = MAX_EDGE) {
  const width = Number(size && size.width) || 0;
  const height = Number(size && size.height) || 0;
  const longest = Math.max(width, height);
  if (longest <= maxEdge || longest === 0) return null;
  const scale = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale))
  };
}

// Cloud models answer in their own aspect ratio (2:3, 1:1, …). Centre-cropping
// to the canonical illustration ratio keeps the whole composition visible and
// makes the preview identical to the exported slide, instead of letting every
// layout frame crop the picture again in a different place.
function cropRectToAspect(size, aspect) {
  const width = Number(size && size.width) || 0;
  const height = Number(size && size.height) || 0;
  if (width <= 0 || height <= 0) return null;
  const current = width / height;
  if (Math.abs(current - aspect) < 0.005) return null;
  if (current > aspect) {
    const cropWidth = Math.max(1, Math.round(height * aspect));
    return { x: Math.max(0, Math.round((width - cropWidth) / 2)), y: 0, width: cropWidth, height };
  }
  const cropHeight = Math.max(1, Math.round(width / aspect));
  return { x: 0, y: Math.max(0, Math.round((height - cropHeight) / 2)), width, height: cropHeight };
}

function encodeLocalJpeg(buffer, createImage) {
  const image = createImage(buffer);
  if (!image || (typeof image.isEmpty === 'function' && image.isEmpty())) return '';
  const size = typeof image.getSize === 'function' ? image.getSize() : { width: 0, height: 0 };
  const rect = cropRectToAspect(size, CANVAS_ASPECT);
  let source = image;
  let sourceSize = size;
  if (rect && typeof image.crop === 'function') {
    const cropped = image.crop(rect);
    if (cropped && (typeof cropped.isEmpty !== 'function' || !cropped.isEmpty())) {
      source = cropped;
      sourceSize = { width: rect.width, height: rect.height };
    }
  }
  const scale = scaledSize(sourceSize);
  const target = scale ? source.resize({ ...scale, quality: 'best' }) : source;
  const jpeg = typeof target.toJPEG === 'function' ? target.toJPEG(JPEG_QUALITY) : null;
  if (!jpeg || jpeg.length === 0) return '';
  return `data:image/jpeg;base64,${Buffer.from(jpeg).toString('base64')}`;
}

// Returns { imageUrl, localized, sourceUrl?, warning? }. Any failure keeps the
// remote URL so cloud generation still works, only less durable.
async function localizeImage(url, options = {}) {
  const source = String(url || '');
  if (!isRemoteImageUrl(source)) return { imageUrl: source, localized: false };
  try {
    const createImage = options.createImage
      || (options.nativeImage ? (buffer) => options.nativeImage.createFromBuffer(buffer) : null);
    if (!createImage) throw new Error('缺少本地图片编码器');
    const buffer = await downloadImageBuffer(source, options);
    const dataUrl = encodeLocalJpeg(buffer, createImage);
    if (!dataUrl) throw new Error('无法解析远程图片');
    return { imageUrl: dataUrl, localized: true, sourceUrl: source };
  } catch (err) {
    const warning = err && err.message ? err.message : String(err);
    log.warn(`云端配图本地化失败，保留远程地址: ${warning}`);
    return { imageUrl: source, localized: false, sourceUrl: source, warning };
  }
}

module.exports = {
  MAX_IMAGE_BYTES,
  TARGET_ASPECT: CANVAS_ASPECT,
  isRemoteImageUrl,
  downloadImageBuffer,
  cropRectToAspect,
  encodeLocalJpeg,
  localizeImage
};
