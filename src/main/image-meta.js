// Lightweight image header parsing for PNG / GIF / JPEG / WebP.
// PptxGenJS derives its `cover` crop from the aspect ratio we hand it, so the
// builder needs real pixel dimensions to centre-crop illustrations without
// stretching them. Unknown or truncated headers return null and the caller
// falls back to the frame size.
const { log } = require('./log');

const JPEG_SOF_MARKERS = new Set([
  0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF
]);

function validSize(dims) {
  if (!dims) return null;
  const { width, height } = dims;
  if (!Number.isFinite(width) || !Number.isFinite(height)) return null;
  if (width <= 0 || height <= 0 || width > 100000 || height > 100000) return null;
  return { width, height };
}

function readPngSize(buffer) {
  if (buffer.length < 24) return null;
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

function readGifSize(buffer) {
  if (buffer.length < 10) return null;
  return { width: buffer.readUInt16LE(6), height: buffer.readUInt16LE(8) };
}

function readJpegSize(buffer) {
  let offset = 2;
  while (offset + 3 < buffer.length) {
    if (buffer[offset] !== 0xFF) {
      offset += 1;
      continue;
    }
    let marker = buffer[offset + 1];
    while (marker === 0xFF && offset + 2 < buffer.length) {
      offset += 1;
      marker = buffer[offset + 1];
    }
    // Standalone markers carry no length field.
    if (marker === 0x01 || (marker >= 0xD0 && marker <= 0xD9)) {
      offset += 2;
      continue;
    }
    if (offset + 3 >= buffer.length) return null;
    const segmentLength = buffer.readUInt16BE(offset + 2);
    if (segmentLength < 2) return null;
    if (JPEG_SOF_MARKERS.has(marker)) {
      if (offset + 8 >= buffer.length) return null;
      return { height: buffer.readUInt16BE(offset + 5), width: buffer.readUInt16BE(offset + 7) };
    }
    offset += 2 + segmentLength;
  }
  return null;
}

function readWebpSize(buffer) {
  if (buffer.length < 30) return null;
  const chunkId = buffer.toString('ascii', 12, 16);
  const dataStart = 20;
  if (chunkId === 'VP8 ') {
    if (buffer.length < dataStart + 10) return null;
    return {
      width: buffer.readUInt16LE(dataStart + 6) & 0x3FFF,
      height: buffer.readUInt16LE(dataStart + 8) & 0x3FFF
    };
  }
  if (chunkId === 'VP8L') {
    if (buffer.length < dataStart + 5 || buffer[dataStart] !== 0x2F) return null;
    const bits = buffer.readUInt32LE(dataStart + 1);
    return { width: (bits & 0x3FFF) + 1, height: ((bits >>> 14) & 0x3FFF) + 1 };
  }
  if (chunkId === 'VP8X') {
    if (buffer.length < dataStart + 10) return null;
    const width = 1 + (buffer[dataStart + 4] | (buffer[dataStart + 5] << 8) | (buffer[dataStart + 6] << 16));
    const height = 1 + (buffer[dataStart + 7] | (buffer[dataStart + 8] << 8) | (buffer[dataStart + 9] << 16));
    return { width, height };
  }
  return null;
}

function getImageDimensions(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 10) return null;
  try {
    if (buffer.readUInt32BE(0) === 0x89504E47 && buffer.readUInt32BE(4) === 0x0D0A1A0A) {
      return validSize(readPngSize(buffer));
    }
    const head = buffer.toString('ascii', 0, 6);
    if (head === 'GIF87a' || head === 'GIF89a') return validSize(readGifSize(buffer));
    if (buffer[0] === 0xFF && buffer[1] === 0xD8) return validSize(readJpegSize(buffer));
    if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') {
      return validSize(readWebpSize(buffer));
    }
  } catch (err) {
    log.warn('Failed to read image dimensions:', err.message);
  }
  return null;
}

function getDataUriDimensions(dataUri) {
  const match = /^data:image\/[^;,]+;base64,(.+)$/i.exec(String(dataUri || ''));
  if (!match) return null;
  return getImageDimensions(Buffer.from(match[1], 'base64'));
}

module.exports = {
  getImageDimensions,
  getDataUriDimensions
};
