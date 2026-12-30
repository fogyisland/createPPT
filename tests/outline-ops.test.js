import { describe, expect, it } from 'vitest';
import ops from '../src/outline-ops.js';

function makeOutline(count) {
  return Array.from({ length: count }, (_, index) => ({
    page: index + 1,
    title: `页面 ${index + 1}`,
    summary: '',
    content: [`要点 ${index + 1}`],
    notes: '',
    visual: ''
  }));
}

// A deck whose second page really is a table of contents.
function makeOutlineWithToc(count) {
  const outline = makeOutline(count);
  outline[1].title = '目录';
  return outline;
}

describe('content index rules', () => {
  it('locks the cover and a real table of contents', () => {
    const outline = makeOutlineWithToc(4);
    expect(ops.contentStartIndex(outline)).toBe(2);
    expect(ops.isContentIndex(outline, 0)).toBe(false);
    expect(ops.isContentIndex(outline, 1)).toBe(false);
    expect(ops.isContentIndex(outline, 2)).toBe(true);
    expect(ops.isContentIndex(outline, 3)).toBe(true);
    expect(ops.isContentIndex(outline, 4)).toBe(false);
  });

  it('keeps the second page editable when it is not a table of contents', () => {
    // The built-in PPT Skill does not force a TOC page, so page 2 is often a
    // normal content page and must not be locked.
    const outline = makeOutline(4);
    expect(ops.contentStartIndex(outline)).toBe(1);
    expect(ops.isContentIndex(outline, 1)).toBe(true);
    expect(ops.isContentIndex(outline, 0)).toBe(false);
  });

  it('treats a single-page deck as having no editable content page', () => {
    expect(ops.contentStartIndex(makeOutline(1))).toBe(1);
    expect(ops.isContentIndex(makeOutline(1), 0)).toBe(false);
  });
});

describe('addPage', () => {
  it('appends a blank content page and renumbers pages', () => {
    const outline = makeOutline(3);
    const result = ops.addPage({ outline, images: { 2: 'img-2' } });
    expect(result.ok).toBe(true);
    expect(result.outline).toHaveLength(4);
    expect(result.outline[3].title).toBe('新页面');
    expect(result.outline[3].content.length).toBeGreaterThan(0);
    expect(result.outline.map((page) => page.page)).toEqual([1, 2, 3, 4]);
    expect(result.images).toEqual({ 2: 'img-2' });
    expect(result.focusIndex).toBe(3);
    expect(outline).toHaveLength(3);
  });

  it('refuses to exceed the page cap', () => {
    const result = ops.addPage({ outline: makeOutline(ops.MAX_PAGES), images: {} });
    expect(result.ok).toBe(false);
    expect(result.error).toContain('40 页');
  });
});

describe('deletePage', () => {
  it('removes a content page and shifts later images down', () => {
    const outline = makeOutline(5);
    const images = { 0: 'cover', 2: 'a', 3: 'b', 4: 'c' };
    const result = ops.deletePage({ outline, images }, 2);
    expect(result.ok).toBe(true);
    expect(result.outline.map((page) => page.title)).toEqual(['页面 1', '页面 2', '页面 4', '页面 5']);
    expect(result.outline.map((page) => page.page)).toEqual([1, 2, 3, 4]);
    expect(result.images).toEqual({ 0: 'cover', 2: 'b', 3: 'c' });
    expect(images).toEqual({ 0: 'cover', 2: 'a', 3: 'b', 4: 'c' });
  });

  it('rejects deleting cover or directory pages', () => {
    const outline = makeOutlineWithToc(4);
    expect(ops.deletePage({ outline, images: {} }, 0).ok).toBe(false);
    expect(ops.deletePage({ outline, images: {} }, 1).ok).toBe(false);
    expect(ops.deletePage({ outline, images: {} }, 9).ok).toBe(false);
    // Page 2 of a deck without a table of contents is a normal content page.
    expect(ops.deletePage({ outline: makeOutline(4), images: {} }, 1).ok).toBe(true);
  });
});

describe('duplicatePage', () => {
  it('inserts a copy right after the page and copies its image', () => {
    const outline = makeOutline(4);
    const images = { 2: 'a', 3: 'b' };
    const result = ops.duplicatePage({ outline, images }, 2);
    expect(result.ok).toBe(true);
    expect(result.outline).toHaveLength(5);
    expect(result.outline[2].title).toBe('页面 3');
    expect(result.outline[3].title).toBe('页面 3（副本）');
    expect(result.outline[4].title).toBe('页面 4');
    expect(result.images).toEqual({ 2: 'a', 3: 'a', 4: 'b' });
    expect(result.focusIndex).toBe(3);
  });

  it('does not duplicate locked pages', () => {
    expect(ops.duplicatePage({ outline: makeOutlineWithToc(4), images: {} }, 1).ok).toBe(false);
    expect(ops.duplicatePage({ outline: makeOutlineWithToc(4), images: {} }, 0).ok).toBe(false);
    // Page 2 of a deck without a table of contents is a normal content page.
    expect(ops.duplicatePage({ outline: makeOutline(4), images: {} }, 1).ok).toBe(true);
  });
});

describe('movePage', () => {
  it('moves a page up / down together with its image', () => {
    const outline = makeOutline(5);
    const images = { 2: 'a', 3: 'b', 4: 'c' };
    const up = ops.movePage({ outline, images }, 3, -1);
    expect(up.ok).toBe(true);
    expect(up.outline.map((page) => page.title)).toEqual(['页面 1', '页面 2', '页面 4', '页面 3', '页面 5']);
    expect(up.images).toEqual({ 2: 'b', 3: 'a', 4: 'c' });
    expect(up.focusIndex).toBe(2);

    const down = ops.movePage({ outline, images }, 3, 1);
    expect(down.ok).toBe(true);
    expect(down.outline.map((page) => page.title)).toEqual(['页面 1', '页面 2', '页面 3', '页面 5', '页面 4']);
    expect(down.images).toEqual({ 2: 'a', 3: 'c', 4: 'b' });
    expect(down.focusIndex).toBe(4);
  });

  it('keeps swapped images unique even when only one slide had a picture', () => {
    const outline = makeOutline(4);
    const result = ops.movePage({ outline, images: { 2: 'a' } }, 2, 1);
    expect(result.ok).toBe(true);
    expect(result.images).toEqual({ 3: 'a' });
  });

  it('blocks moving past the first content page or the end', () => {
    const outline = makeOutlineWithToc(4);
    expect(ops.movePage({ outline, images: {} }, 2, -1).ok).toBe(false);
    expect(ops.movePage({ outline, images: {} }, 3, 1).ok).toBe(false);
    expect(ops.movePage({ outline, images: {} }, 1, 1).ok).toBe(false);
  });

  it('lets page 2 move up when it is not a table of contents', () => {
    const outline = makeOutline(4);
    expect(ops.movePage({ outline, images: {} }, 1, -1).ok).toBe(false);
    expect(ops.movePage({ outline, images: {} }, 2, -1).ok).toBe(true);
  });
});

describe('applyAction', () => {
  it('dispatches actions and rejects unknown ones', () => {
    const outline = makeOutline(4);
    expect(ops.applyAction({ outline, images: {} }, 'add', -1).outline).toHaveLength(5);
    expect(ops.applyAction({ outline, images: {} }, 'delete', 2).outline).toHaveLength(3);
    expect(ops.applyAction({ outline, images: {} }, 'duplicate', 2).outline).toHaveLength(5);
    expect(ops.applyAction({ outline, images: {} }, 'up', 3).outline[2].title).toBe('页面 4');
    expect(ops.applyAction({ outline, images: {} }, 'down', 2).outline[3].title).toBe('页面 3');
    const bad = ops.applyAction({ outline, images: {} }, 'merge', 2);
    expect(bad.ok).toBe(false);
    expect(bad.error).toContain('未知操作');
  });
});
