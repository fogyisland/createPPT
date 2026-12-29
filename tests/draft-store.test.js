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
