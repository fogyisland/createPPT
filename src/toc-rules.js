// Single source of truth for "is this page the table of contents?". The main
// process (slide layout) and the renderer (editor + illustration targets) used
// to disagree: the renderer hard-coded `index === 1` while the layout engine
// only treated a page as the TOC when its title said so. The built-in PPT
// Skill does not force a TOC page, so page 2 is often a normal content page
// and must keep its illustration, its editing ops and its layout.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TocRules = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  const TOC_TITLE_PATTERN = /^(?:目录|议程|contents|agenda|table\s+of\s+contents)$/i;

  function isTocTitle(title) {
    const text = String(title || '').trim();
    if (!text) return false;
    return TOC_TITLE_PATTERN.test(text);
  }

  // Only the second page can be the table of contents (the first one is always
  // the cover), which mirrors main/slide-preview.js buildPreviewModel.
  function isTocPage(page, index, outlineLength) {
    if (index !== 1) return false;
    if (Number(outlineLength) <= 1) return false;
    return isTocTitle(page && page.title);
  }

  return { isTocTitle, isTocPage, TOC_TITLE_PATTERN };
});
