import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import draftStoreModule from '../src/main/draft-store.js';

const { createDraftStore, isValidDraft, DRAFT_VERSION } = draftStoreModule;

const tempDirs = [];

function makeTempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'createppt-draft-'));
  tempDirs.push(dir);
  return dir;
}

afterAll(() => {
  tempDirs.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true }));
});

function sampleDraft(extra = {}) {
  return {
    content: { title: '草稿', outline: [{ title: '封面', content: [] }] },
    images: { 0: 'data:image/jpeg;base64,AAAA' },
    themeId: 'corporate',
    topic: '草稿主题',
    savedAt: 1700000000000,
    ...extra
  };
}

describe('draft store', () => {
  it('requires a file path', () => {
    expect(() => createDraftStore({})).toThrow('文件路径');
  });

  it('saves, loads and clears a draft', () => {
    const dir = makeTempDir();
    const store = createDraftStore({ filePath: path.join(dir, 'nested', 'draft.json') });
    expect(store.load()).toBeNull();
    const result = store.save(sampleDraft());
    expect(result).toMatchObject({ saved: true, droppedImages: false });
    const loaded = store.load();
    expect(loaded.version).toBe(DRAFT_VERSION);
    expect(loaded.content.title).toBe('草稿');
    expect(loaded.images[0]).toBe('data:image/jpeg;base64,AAAA');
    expect(store.clear()).toBe(true);
    expect(store.load()).toBeNull();
  });

  it('rejects incomplete drafts and returns null for corrupt files', () => {
    const dir = makeTempDir();
    const filePath = path.join(dir, 'draft.json');
    const store = createDraftStore({ filePath });
    expect(() => store.save({ content: { title: 'x' } })).toThrow('不完整');
    fs.writeFileSync(filePath, '{ broken', 'utf8');
    expect(store.load()).toBeNull();
  });

  it('drops images when the draft is too large, then rejects if still too large', () => {
    const dir = makeTempDir();
    const filePath = path.join(dir, 'draft.json');
    const bigImage = 'data:image/jpeg;base64,' + 'A'.repeat(4096);
    const store = createDraftStore({ filePath, maxBytes: 2048 });
    const result = store.save(sampleDraft({ images: { 0: bigImage } }));
    expect(result).toMatchObject({ saved: true, droppedImages: true });
    expect(store.load().images).toEqual({});
    const tiny = createDraftStore({ filePath, maxBytes: 60 });
    expect(() => tiny.save(sampleDraft())).toThrow('草稿过大');
  });

  it('validates drafts structurally', () => {
    expect(isValidDraft(null)).toBe(false);
    expect(isValidDraft({ content: { outline: [] } })).toBe(false);
    expect(isValidDraft({ content: { outline: [{ title: 'x' }] } })).toBe(true);
  });
});

describe('draft store illustrations', () => {
  const PNG_1PX = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

  it('stores an illustration as its own file and reads it back', () => {
    const dir = makeTempDir();
    const store = createDraftStore({ filePath: path.join(dir, 'draft.json') });
    const name = store.saveImage(PNG_1PX);
    expect(name).toMatch(/^[a-f0-9]{40}\.png$/);
    expect(fs.existsSync(path.join(store.imageDir, name))).toBe(true);
    expect(store.readImage(name)).toBe(PNG_1PX);
  });

  it('gives the same picture the same name and never writes it twice', () => {
    const dir = makeTempDir();
    const store = createDraftStore({ filePath: path.join(dir, 'draft.json') });
    const first = store.saveImage(PNG_1PX);
    const mtime = fs.statSync(path.join(store.imageDir, first)).mtimeMs;
    const second = store.saveImage(PNG_1PX);
    expect(second).toBe(first);
    expect(fs.statSync(path.join(store.imageDir, first)).mtimeMs).toBe(mtime);
  });

  it('keeps the draft document small by referencing the pictures', () => {
    const dir = makeTempDir();
    const filePath = path.join(dir, 'draft.json');
    const store = createDraftStore({ filePath });
    const name = store.saveImage(PNG_1PX);
    const result = store.save(sampleDraft({ images: {}, imageRefs: { 0: name } }));
    expect(result.saved).toBe(true);
    expect(result.bytes).toBeLessThan(2048);
    expect(store.load().imageRefs).toEqual({ 0: name });
  });

  it('removes pictures the draft no longer references', () => {
    const dir = makeTempDir();
    const store = createDraftStore({ filePath: path.join(dir, 'draft.json') });
    const kept = store.saveImage(PNG_1PX);
    const dropped = store.saveImage(PNG_1PX.replace('iVBOR', 'iVBoR'));
    expect(fs.existsSync(path.join(store.imageDir, dropped))).toBe(true);
    store.save(sampleDraft({ images: {}, imageRefs: { 0: kept } }));
    expect(fs.existsSync(path.join(store.imageDir, kept))).toBe(true);
    expect(fs.existsSync(path.join(store.imageDir, dropped))).toBe(false);
  });

  it('refuses a file name that would escape the illustration folder', () => {
    const dir = makeTempDir();
    const store = createDraftStore({ filePath: path.join(dir, 'draft.json') });
    expect(() => store.readImage('../../settings.json')).toThrow('非法');
    expect(() => store.readImage('not-a-hash.png')).toThrow('非法');
  });

  it('rejects a payload that is not an image data URL', () => {
    const dir = makeTempDir();
    const store = createDraftStore({ filePath: path.join(dir, 'draft.json') });
    expect(() => store.saveImage('not-a-data-url')).toThrow('data URL');
    expect(() => store.saveImage('data:text/plain;base64,AAAA')).toThrow('不支持');
  });
});
