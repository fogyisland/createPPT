import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  MAX_IMAGE_BYTES,
  TARGET_ASPECT,
  cropRectToAspect,
  isRemoteImageUrl,
  downloadImageBuffer,
  encodeLocalJpeg,
  localizeImage
} from '../src/main/image-localizer.js';

function pngResponse(bytes = [1, 2, 3, 4], headers = {}) {
  return {
    ok: true,
    status: 200,
    headers: {
      get: (name) => headers[String(name).toLowerCase()] || null
    },
    arrayBuffer: async () => new Uint8Array(bytes).buffer
  };
}

function fakeImage(size = { width: 1024, height: 1536 }) {
  const resized = [];
  const cropped = [];
  const makeImage = (currentSize) => ({
    isEmpty: () => false,
    getSize: () => currentSize,
    crop: (rect) => {
      cropped.push(rect);
      return makeImage({ width: rect.width, height: rect.height });
    },
    resize: (options) => {
      resized.push(options);
      return { toJPEG: () => Buffer.from([0xAA, 0xBB]) };
    },
    toJPEG: () => Buffer.from([0xCC])
  });
  return {
    resized,
    cropped,
    create: (_buffer) => makeImage(size)
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('isRemoteImageUrl', () => {
  it('detects http(s) links only', () => {
    expect(isRemoteImageUrl('https://cdn.example.com/a.png')).toBe(true);
    expect(isRemoteImageUrl('http://cdn.example.com/a.png')).toBe(true);
    expect(isRemoteImageUrl('data:image/jpeg;base64,AAAA')).toBe(false);
    expect(isRemoteImageUrl('')).toBe(false);
  });
});

describe('downloadImageBuffer', () => {
  it('returns the response body as a buffer', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(pngResponse([9, 8, 7]));
    const buffer = await downloadImageBuffer('https://cdn.example.com/a.png', { fetchImpl });
    expect(buffer).toEqual(Buffer.from([9, 8, 7]));
    expect(fetchImpl.mock.calls[0][0]).toBe('https://cdn.example.com/a.png');
  });

  it('rejects non-2xx responses and oversized payloads', async () => {
    const failing = vi.fn().mockResolvedValue({ ok: false, status: 404 });
    await expect(downloadImageBuffer('https://cdn.example.com/a.png', { fetchImpl: failing }))
      .rejects.toThrow('HTTP 404');

    const declared = vi.fn().mockResolvedValue(pngResponse([1], { 'content-length': String(MAX_IMAGE_BYTES + 1) }));
    await expect(downloadImageBuffer('https://cdn.example.com/a.png', { fetchImpl: declared }))
      .rejects.toThrow('图片过大');

    const empty = vi.fn().mockResolvedValue(pngResponse([]));
    await expect(downloadImageBuffer('https://cdn.example.com/a.png', { fetchImpl: empty }))
      .rejects.toThrow('图片内容为空');
  });
});

describe('cropRectToAspect', () => {
  it('centre-crops a tall 2:3 picture down to the canonical 5:6 ratio', () => {
    const rect = cropRectToAspect({ width: 1024, height: 1536 }, TARGET_ASPECT);
    expect(rect).toEqual({ x: 0, y: 154, width: 1024, height: 1229 });
    expect(rect.width / rect.height).toBeCloseTo(TARGET_ASPECT, 3);
  });

  it('centre-crops a square picture on both sides', () => {
    const rect = cropRectToAspect({ width: 512, height: 512 }, TARGET_ASPECT);
    expect(rect).toEqual({ x: 43, y: 0, width: 427, height: 512 });
  });

  it('keeps pictures that already match the canonical ratio', () => {
    expect(cropRectToAspect({ width: 1000, height: 1200 }, TARGET_ASPECT)).toBeNull();
    expect(cropRectToAspect({ width: 0, height: 0 }, TARGET_ASPECT)).toBeNull();
  });
});

describe('encodeLocalJpeg', () => {
  it('crops to the canonical ratio and resizes oversized images down', () => {
    const image = fakeImage({ width: 1024, height: 1536 });
    const dataUrl = encodeLocalJpeg(Buffer.from([1]), image.create);
    expect(dataUrl).toBe(`data:image/jpeg;base64,${Buffer.from([0xAA, 0xBB]).toString('base64')}`);
    expect(image.cropped).toHaveLength(1);
    expect(image.cropped[0]).toMatchObject({ width: 1024, height: 1229 });
    expect(image.resized).toHaveLength(1);
    expect(image.resized[0]).toMatchObject({ width: 853, height: 1024 });
  });

  it('keeps the original size when already within the limit', () => {
    const image = fakeImage({ width: 512, height: 512 });
    const dataUrl = encodeLocalJpeg(Buffer.from([1]), image.create);
    expect(dataUrl).toBe(`data:image/jpeg;base64,${Buffer.from([0xCC]).toString('base64')}`);
    expect(image.resized).toHaveLength(0);
  });
});

describe('localizeImage', () => {
  it('turns a remote URL into a local JPEG data URL', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(pngResponse([5, 6, 7]));
    const image = fakeImage({ width: 800, height: 800 });
    const result = await localizeImage('https://cdn.example.com/a.png', { fetchImpl, createImage: image.create });
    expect(result).toEqual({
      imageUrl: `data:image/jpeg;base64,${Buffer.from([0xCC]).toString('base64')}`,
      localized: true,
      sourceUrl: 'https://cdn.example.com/a.png'
    });
  });

  it('keeps data URLs untouched without downloading', async () => {
    const fetchImpl = vi.fn();
    const result = await localizeImage('data:image/png;base64,AAAA', { fetchImpl, createImage: fakeImage().create });
    expect(result).toEqual({ imageUrl: 'data:image/png;base64,AAAA', localized: false });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('falls back to the remote URL when download or decoding fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fetchImpl = vi.fn().mockRejectedValue(new Error('network down'));
    const result = await localizeImage('https://cdn.example.com/a.png', { fetchImpl, createImage: fakeImage().create });
    expect(result).toMatchObject({
      imageUrl: 'https://cdn.example.com/a.png',
      localized: false,
      warning: 'network down'
    });
    expect(warn).toHaveBeenCalled();

    const unusable = {
      create: () => ({
        isEmpty: () => true,
        getSize: () => ({ width: 10, height: 10 })
      })
    };
    const okFetch = vi.fn().mockResolvedValue(pngResponse([1]));
    const undecodable = await localizeImage('https://cdn.example.com/b.png', {
      fetchImpl: okFetch,
      createImage: unusable.create
    });
    expect(undecodable.localized).toBe(false);
    expect(undecodable.imageUrl).toBe('https://cdn.example.com/b.png');
  });
});
