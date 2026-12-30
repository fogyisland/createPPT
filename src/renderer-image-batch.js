/* The illustration batches: generating every page, cancelling a run,
redrawing a single page and redrawing after a theme change. */

function cancelImageJob() {
  if (!activeImageJob || activeImageJob.canceled) return;
  activeImageJob.canceled = true;
  const cancelBtn = document.getElementById('cancelImgBtn');
  if (cancelBtn) {
    cancelBtn.disabled = true;
    cancelBtn.textContent = '正在取消...';
  }
  statusText.textContent = '正在取消配图生成...';
  window.electronAPI.cancelRequest(activeImageJob.requestId)
    .catch((err) => logWarn('取消请求失败:', err.message || err));
}

async function collectImageTargets({ onlyMissing = false } = {}) {
  const support = await loadImageSupportMap();
  const outline = currentContent.outline;
  const map = support || {};
  const targets = [];
  let unsupported = 0;
  for (let i = 0; i < outline.length; i += 1) {
    if (isTocOutlineIndex(i)) {
      unsupported += 1;
      continue;
    }
    if (map[i] === false) {
      unsupported += 1;
      continue;
    }
    if (onlyMissing && generatedImages[i]) continue;
    targets.push(i);
  }
  return { support: map, targets, unsupported };
}

// Three concurrent cloud requests keep a 10-page deck moving without tripping
// typical per-key rate limits; local rendering stays serial because it shares
// one hidden Chromium window.
const CLOUD_IMAGE_CONCURRENCY = 3;

async function runCloudImageBatch({ targets, settings, theme, job, outline }) {
  const failures = [];
  let hasFatalFailure = false;
  let done = 0;
  let cursor = 0;
  const worker = async () => {
    while (!job.canceled && !hasFatalFailure) {
      const position = cursor;
      cursor += 1;
      if (position >= targets.length) return;
      const index = targets[position];
      const progress = { position: position + 1, total: targets.length };
      const outcome = await generateCloudImageForPage(outline[index], index, progress, settings, theme, job.requestId);
      if (!outcome.failure) {
        done += 1;
        continue;
      }
      if (job.canceled || outcome.canceled) return;
      failures.push(outcome.failure);
      if (outcome.fatal) {
        hasFatalFailure = true;
        return;
      }
    }
  };
  const workerCount = Math.min(CLOUD_IMAGE_CONCURRENCY, targets.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return { failures, hasFatalFailure, done };
}

async function runImageBatch({ targets, isLocal, settings, theme, job, runVariant = 0 }) {
  const outline = currentContent.outline;
  if (!isLocal) return runCloudImageBatch({ targets, settings, theme, job, outline });
  const failures = [];
  let hasFatalFailure = false;
  let previousMotif = neighborMotif(targets[0]);
  // The style of the previous page is handed over so two consecutive slides
  // never end up with the same visual treatment.
  let previousStyle = neighborStyle(targets[0]);
  let done = 0;
  for (let position = 0; position < targets.length; position += 1) {
    if (job.canceled) break;
    const index = targets[position];
    const progress = { position: position + 1, total: targets.length };
    const outcome = await generateLocalImageForPage(outline[index], index, progress, previousMotif, runVariant, previousStyle);
    if (!outcome.failure) {
      done += 1;
      previousMotif = outcome.motif || previousMotif;
      previousStyle = outcome.style || previousStyle;
      continue;
    }
    if (job.canceled || outcome.canceled) break;
    failures.push(outcome.failure);
    if (outcome.fatal) {
      hasFatalFailure = true;
      break;
    }
  }
  return { failures, hasFatalFailure, done };
}

function finishImageBatch({ job, outcome, targets, unsupported }) {
  if (job.canceled) {
    const message = `已取消配图生成（已完成 ${outcome.done} 页）`;
    updateProgress(100, message);
    statusText.textContent = message;
    return;
  }
  if (outcome.failures.length > 0) {
    reportImageFailures(outcome.failures, outcome.hasFatalFailure, targets.length);
    return;
  }
  const skipNote = unsupported > 0 ? `，已跳过 ${unsupported} 页数据/章节版式` : '';
  updateProgress(100, '配图生成完成!');
  statusText.textContent = `配图已生成（共 ${outcome.done} 页${skipNote}），可继续编辑或生成 PPT`;
}

async function generateAllImages({ onlyMissing = false } = {}) {
  if (!currentContent || !currentContent.outline) return;
  if (activeImageJob) return;
  syncOutlineFromEditor();
  const generateImgBtn = document.getElementById(onlyMissing ? 'fillImagesBtn' : 'generateImgBtn');
  const cancelBtn = document.getElementById('cancelImgBtn');
  const settings = await resolveImageSettings();
  if (!isCloudImageReady(settings)) return;
  const { targets, unsupported } = await collectImageTargets({ onlyMissing });
  if (targets.length === 0) {
    const message = unsupported > 0
      ? '数据图表与章节版式自动保留原排版，没有需要配图的页面'
      : '所有可配图页面都已有配图';
    updateProgress(100, message);
    statusText.textContent = message;
    return;
  }
  hideError();
  setLoading(true, generateImgBtn);
  if (cancelBtn) {
    cancelBtn.classList.remove('d-none');
    cancelBtn.disabled = false;
    cancelBtn.textContent = '取消配图';
  }
  const job = { canceled: false, requestId: `img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` };
  activeImageJob = job;
  const isLocal = settings.provider === 'local';
  const theme = themes[currentThemeId] || themes.corporate;
  // Lock one rendering family for the whole deck before drawing.
  if (isLocal) await resolveDeckStyleFamily();
  // Every batch run rotates the composition variant, so pressing "生成配图"
  // again produces new artwork instead of repeating the previous pictures.
  imageRunVariant += 1;
  updateProgress(0, isLocal ? '正在本地绘制配图...' : '正在生成配图...');
  let outcome;
  try {
    outcome = await runImageBatch({ targets, isLocal, settings, theme, job, runVariant: imageRunVariant });
  } finally {
    activeImageJob = null;
    if (cancelBtn) cancelBtn.classList.add('d-none');
    setLoading(false, generateImgBtn);
  }
  schedulePreviewRefresh(0);
  scheduleDraftSave();
  finishImageBatch({ job, outcome, targets, unsupported });
}

async function regeneratePageImage(index, trigger) {
  if (!currentContent || !currentContent.outline || !currentContent.outline[index]) return;
  if (activeImageJob) {
    statusText.textContent = '正在批量生成配图，请等待或先取消';
    return;
  }
  syncOutlineFromEditor();
  const settings = await resolveImageSettings();
  if (!isCloudImageReady(settings)) return;
  const support = await loadImageSupportMap();
  if (support && support[index] === false) {
    statusText.textContent = `第 ${index + 1} 页为数据图表或章节版式，自动保留原排版，无需配图`;
    return;
  }
  hideError();
  setLoading(true, trigger);
  const outline = currentContent.outline;
  const pageData = outline[index];
  const theme = themes[currentThemeId] || themes.corporate;
  const progress = { position: 1, total: 1 };
  // Every manual redraw bumps the page variant, so the composition changes
  // instead of re-rendering the very same picture.
  const variant = ((generatedImageMeta[index] && generatedImageMeta[index].variant) || 0) + 1;
  try {
    const outcome = settings.provider === 'local'
      ? await generateLocalImageForPage(pageData, index, progress, neighborMotif(index), variant, neighborStyle(index))
      : await generateCloudImageForPage(pageData, index, progress, settings, theme, '');
    if (outcome.failure) {
      showError(`配图失败：${outcome.failure}`);
      statusText.textContent = `第 ${index + 1} 页配图生成失败`;
      return;
    }
    updatePageImageUi(index);
    schedulePreviewRefresh(0);
    scheduleDraftSave();
    statusText.textContent = `第 ${index + 1} 页配图已更新`;
  } finally {
    setLoading(false, trigger);
  }
}

function reportThemeRedraw(result) {
  if (!result || (result.done === 0 && result.failed === 0)) return;
  if (result.done > 0) {
    const failNote = result.failed > 0 ? `（${result.failed} 张失败，可逐页重绘）` : '';
    showThemeHint(`已按新配色重绘 ${result.done} 张本地配图${failNote}`);
    return;
  }
  showThemeHint('本地配图重绘失败，请点击「重绘配图」重试', true);
}

async function redrawLocalImagesForTheme(indexes) {
  const seq = ++themeRedrawSeq;
  const support = await loadImageSupportMap();
  let done = 0;
  let failed = 0;
  for (const index of indexes) {
    if (seq !== themeRedrawSeq) break;
    const pageData = currentContent && currentContent.outline ? currentContent.outline[index] : null;
    if (!pageData || (support && support[index] === false)) continue;
    const meta = generatedImageMeta[index] || {};
    try {
      const result = await window.electronAPI.renderVisual({
        page: pageData,
        index,
        motif: meta.motif || '',
        // Theme switches keep the composition and only repaint it.
        variant: meta.variant || 0,
        role: illustrationRole(index),
        style: styleForPage(index),
        topic: topicInput.value.trim(),
        direction: directionSelect?.value || 'auto',
        themeId: currentThemeId || styleSelect.value,
        customPrimary: themes.custom?.primary || customThemePrimary
      });
      if (!result?.success || !result.dataUrl) {
        failed += 1;
        continue;
      }
      generatedImages[index] = result.dataUrl;
      generatedImageMeta[index] = {
        motif: result.motif || meta.motif || '',
        provider: 'local',
        variant: meta.variant || 0,
        key: imageContentKey(index, pageData)
      };
      renderGeneratedImage(index, result.dataUrl, pageData);
      updatePageImageUi(index);
      done += 1;
    } catch (err) {
      failed += 1;
      logWarn(`重绘第 ${index + 1} 页本地配图失败:`, err.message || err);
    }
  }
  if (done > 0) {
    schedulePreviewRefresh(0);
    scheduleDraftSave();
  }
  if (failed > 0) updateAllPageImageUi();
  return { done, failed };
}

function handleThemeChangeImages() {
  const indexes = Object.keys(generatedImages).map(Number);
  if (indexes.length === 0) return;
  const localIndexes = indexes.filter((i) => generatedImageMeta[i] && generatedImageMeta[i].provider === 'local');
  if (localIndexes.length === 0) {
    showThemeHint('主题已切换，已生成的云端配图配色已过期，可点击「生成配图」或逐页「重绘配图」更新');
    updateAllPageImageUi();
    return;
  }
  if (activeImageJob) {
    showThemeHint('主题已切换，正在生成配图；完成后可再切换主题或重绘本地插画');
    return;
  }
  showThemeHint('主题已切换，正在按新配色重绘本地配图...');
  redrawLocalImagesForTheme(localIndexes)
    .then((result) => reportThemeRedraw(result))
    .catch((err) => showThemeHint(`本地配图重绘失败：${err.message || err}`, true));
}
