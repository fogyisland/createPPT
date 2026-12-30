// Pure outline editing operations shared by the renderer (via window.OutlineOps)
// and the unit tests (via module.exports). Every operation takes a snapshot
// { outline, images } and returns a new snapshot plus focusIndex; inputs are
// never mutated. The cover (index 0) is always locked; the second page is
// locked only when it really is the table of contents (the built-in PPT Skill
// does not force a TOC page, so page 2 is often a normal content page).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./toc-rules.js'));
  } else {
    root.OutlineOps = factory(root.TocRules);
  }
})(typeof self !== 'undefined' ? self : this, function (tocRules) {
  const MAX_PAGES = 40;
  const isTocPage = tocRules && typeof tocRules.isTocPage === 'function'
    ? tocRules.isTocPage
    : function (page, index, outlineLength) {
      if (index !== 1 || Number(outlineLength) <= 1) return false;
      const title = String((page && page.title) || '').trim();
      return /^(?:目录|议程|contents|agenda|table\s+of\s+contents)$/i.test(title);
    };

  function contentStartIndex(outline) {
    const list = Array.isArray(outline) ? outline : [];
    if (list.length <= 1) return list.length;
    return isTocPage(list[1], 1, list.length) ? 2 : 1;
  }

  function isContentIndex(outline, index) {
    const list = Array.isArray(outline) ? outline : [];
    return Number.isInteger(index) && index >= contentStartIndex(list) && index < list.length;
  }

  function getImage(images, index) {
    if (!images || typeof images !== 'object') return '';
    const value = images[index] !== undefined ? images[index] : images[String(index)];
    return typeof value === 'string' ? value : '';
  }

  function setImage(target, index, value) {
    if (value) target[index] = value;
  }

  function createBlankPage() {
    return {
      page: 1,
      title: '新页面',
      summary: '',
      content: ['要点 1', '要点 2', '要点 3'],
      notes: '',
      visual: ''
    };
  }

  function renumber(outline) {
    return outline.map((page, index) => ({ ...page, page: index + 1 }));
  }

  function snapshot(outline, images, focusIndex, error = '') {
    const list = Array.isArray(outline) ? outline.slice() : [];
    return {
      ok: !error,
      error,
      outline: renumber(list),
      images: images && typeof images === 'object' ? { ...images } : {},
      focusIndex
    };
  }

  function reject(state, message) {
    const safe = state && typeof state === 'object' ? state : {};
    const outline = Array.isArray(safe.outline) ? safe.outline : [];
    const images = safe.images && typeof safe.images === 'object' ? safe.images : {};
    const focusIndex = Number.isInteger(safe.index) ? safe.index : Math.max(0, outline.length - 1);
    return snapshot(outline, images, focusIndex, message);
  }

  function addPage(state) {
    const outline = Array.isArray(state && state.outline) ? state.outline : [];
    const images = (state && state.images) || {};
    if (outline.length >= MAX_PAGES) return reject(state, `大纲最多 ${MAX_PAGES} 页`);
    const next = outline.slice();
    next.push(createBlankPage());
    return snapshot(next, images, next.length - 1);
  }

  function deletePage(state, index) {
    const outline = Array.isArray(state && state.outline) ? state.outline : [];
    const images = (state && state.images) || {};
    if (!isContentIndex(outline, index)) return reject({ ...state, index }, '封面与目录页不可删除');
    const nextOutline = outline.filter((_, i) => i !== index);
    const nextImages = {};
    outline.forEach((_, i) => {
      if (i === index) return;
      const target = i > index ? i - 1 : i;
      setImage(nextImages, target, getImage(images, i));
    });
    const focus = Math.min(index, nextOutline.length - 1);
    return snapshot(nextOutline, nextImages, Math.max(focus, contentStartIndex(nextOutline) - 1));
  }

  function duplicatePage(state, index) {
    const outline = Array.isArray(state && state.outline) ? state.outline : [];
    const images = (state && state.images) || {};
    if (!isContentIndex(outline, index)) return reject({ ...state, index }, '封面与目录页不可复制');
    if (outline.length >= MAX_PAGES) return reject({ ...state, index }, `大纲最多 ${MAX_PAGES} 页`);
    const copy = { ...outline[index], title: `${outline[index].title || '未命名页面'}（副本）` };
    const nextOutline = outline.slice(0, index + 1).concat([copy], outline.slice(index + 1));
    const nextImages = {};
    outline.forEach((_, i) => {
      if (i <= index) {
        setImage(nextImages, i, getImage(images, i));
        return;
      }
      setImage(nextImages, i + 1, getImage(images, i));
    });
    setImage(nextImages, index + 1, getImage(images, index));
    return snapshot(nextOutline, nextImages, index + 1);
  }

  function movePage(state, index, delta) {
    const outline = Array.isArray(state && state.outline) ? state.outline : [];
    const images = (state && state.images) || {};
    const target = index + delta;
    if (!isContentIndex(outline, index) || !isContentIndex(outline, target)) {
      return reject({ ...state, index }, '该页无法继续移动');
    }
    const nextOutline = outline.slice();
    [nextOutline[index], nextOutline[target]] = [nextOutline[target], nextOutline[index]];
    const nextImages = { ...images };
    const imageA = getImage(images, index);
    const imageB = getImage(images, target);
    delete nextImages[index];
    delete nextImages[target];
    delete nextImages[String(index)];
    delete nextImages[String(target)];
    setImage(nextImages, target, imageA);
    setImage(nextImages, index, imageB);
    return snapshot(nextOutline, nextImages, target);
  }

  function applyAction(state, action, index) {
    if (action === 'add') return addPage(state);
    if (action === 'delete') return deletePage(state, index);
    if (action === 'duplicate') return duplicatePage(state, index);
    if (action === 'up') return movePage(state, index, -1);
    if (action === 'down') return movePage(state, index, 1);
    return reject({ ...state, index }, `未知操作：${action}`);
  }

  return {
    MAX_PAGES,
    contentStartIndex,
    isContentIndex,
    createBlankPage,
    addPage,
    deletePage,
    duplicatePage,
    movePage,
    applyAction
  };
});
