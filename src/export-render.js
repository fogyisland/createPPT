// Export-mode painter. The main process injects a payload built by
// buildPreviewModel (same descriptors as the live preview and PPTX builder),
// then asks for either one page at a time (PNG capture) or all pages stacked
// (printToPDF). It only orchestrates SlidePreview.renderSlide; no layout logic
// lives here.
(function () {
  const root = document.getElementById('export-root');
  let payload = null;

  function slideHtml(descriptor) {
    return window.SlidePreview.renderSlide(descriptor, payload.model, payload.images || {});
  }

  function waitForImages(scope) {
    const images = Array.from(scope.querySelectorAll('img'));
    const pending = images.map((img) => {
      if (img.complete && img.naturalWidth > 0) return Promise.resolve(true);
      return new Promise((resolve) => {
        img.addEventListener('load', () => resolve(true), { once: true });
        img.addEventListener('error', () => resolve(false), { once: true });
      });
    });
    return Promise.all(pending).then(() => true);
  }

  function setup(data) {
    payload = data && data.model ? data : { model: { slides: [], theme: {} }, images: {} };
    return true;
  }

  function show(index) {
    const descriptor = payload.model.slides[index];
    if (!descriptor) return Promise.resolve(false);
    root.className = 'mode-single';
    root.innerHTML = `<div class="slide-preview-host export-host">${slideHtml(descriptor)}</div>`;
    return waitForImages(root);
  }

  function showAll() {
    root.className = 'mode-all';
    root.innerHTML = payload.model.slides.map((descriptor) =>
      `<section class="export-page"><div class="slide-preview-host export-host">${slideHtml(descriptor)}</div></section>`
    ).join('');
    return waitForImages(root);
  }

  window.SlideExport = { setup, show, showAll };
})();
