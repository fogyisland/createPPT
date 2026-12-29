import { describe, it, expect } from 'vitest';
import { getImageDimensions, getDataUriDimensions } from '../src/main/image-meta.js';
import { buildImagePlacement } from '../src/main/slide-kit.js';

function pngHeader(width, height) {
  const buffer = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buffer, 0);
  buffer.writeUInt32BE(13, 8);
  buffer.write('IHDR', 12, 'ascii');
  buffer.writeUInt32BE(width, 16);
  buffer.writeUInt32BE(height, 20);
  return buffer;
}

function gifHeader(width, height, version = 'GIF89a') {
  const buffer = Buffer.alloc(13);
  buffer.write(version, 0, 'ascii');
  buffer.writeUInt16LE(width, 6);
  buffer.writeUInt16LE(height, 8);
  return buffer;
}

function jpegHeader(width, height) {
  return Buffer.from([
    0xFF, 0xD8, 0xFF, 0xC0, 0x00, 0x11, 0x08,
    (height >> 8) & 0xFF, height & 0xFF,
    (width >> 8) & 0xFF, width & 0xFF,
    0x03, 0x01, 0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01
  ]);
}

function webpVp8xHeader(width, height) {
  const buffer = Buffer.alloc(30);
  buffer.write('RIFF', 0, 'ascii');
  buffer.writeUInt32LE(22, 4);
  buffer.write('WEBP', 8, 'ascii');
  buffer.write('VP8X', 12, 'ascii');
  buffer.writeUInt32LE(10, 16);
  buffer.writeUIntLE(width - 1, 24, 3);
  buffer.writeUIntLE(height - 1, 27, 3);
  return buffer;
}

describe('image header parsing', () => {
  it('reads PNG, GIF, JPEG and WebP dimensions', () => {
    expect(getImageDimensions(pngHeader(1600, 900))).toEqual({ width: 1600, height: 900 });
    expect(getImageDimensions(gifHeader(640, 480))).toEqual({ width: 640, height: 480 });
    expect(getImageDimensions(gifHeader(320, 240, 'GIF87a'))).toEqual({ width: 320, height: 240 });
    expect(getImageDimensions(jpegHeader(1920, 1080))).toEqual({ width: 1920, height: 1080 });
    expect(getImageDimensions(webpVp8xHeader(1024, 768))).toEqual({ width: 1024, height: 768 });
  });

  it('returns null for unknown or truncated data instead of guessing', () => {
    expect(getImageDimensions(null)).toBeNull();
    expect(getImageDimensions(Buffer.from('not an image at all'))).toBeNull();
    expect(getImageDimensions(pngHeader(800, 600).subarray(0, 12))).toBeNull();
    expect(getImageDimensions(Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0x00]))).toBeNull();
  });

  it('reads dimensions from base64 data URIs', () => {
    const dataUri = `data:image/png;base64,${pngHeader(1200, 600).toString('base64')}`;
    expect(getDataUriDimensions(dataUri)).toEqual({ width: 1200, height: 600 });
    expect(getDataUriDimensions('https://example.com/a.png')).toBeNull();
  });
});

describe('buildImagePlacement', () => {
  it('passes the intrinsic aspect ratio as w/h and the frame as sizing for cover crop', () => {
    expect(buildImagePlacement({ x: 5.35, y: 0, w: 4.65, h: 5.625, imageWidth: 1200, imageHeight: 600 }))
      .toEqual({ x: 5.35, y: 0, w: 4.65, h: 2.325, sizing: { type: 'cover', w: 4.65, h: 5.625 } });
  });

  it('keeps portrait ratios intact', () => {
    const placement = buildImagePlacement({ x: 6.05, y: 0, w: 3.95, h: 5.625, imageWidth: 600, imageHeight: 1200 });
    expect(placement.h).toBeCloseTo(7.9, 5);
    expect(placement.sizing).toEqual({ type: 'cover', w: 3.95, h: 5.625 });
  });

  it('falls back to plain box placement when dimensions are unavailable', () => {
    expect(buildImagePlacement({ x: 1, y: 2, w: 3, h: 4, imageWidth: 0, imageHeight: 0 }))
      .toEqual({ x: 1, y: 2, w: 3, h: 4 });
    expect(buildImagePlacement({ x: 1, y: 2, w: 3, h: 4 })).toEqual({ x: 1, y: 2, w: 3, h: 4 });
  });
});
