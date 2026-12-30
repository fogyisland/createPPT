/* The outline editor: reading the fields back into the outline, building
the PPTX, exporting, the page actions and the draft. */

// Every editor field carries its page index as the trailing segment of its
// id ("title-3"), which is how a keystroke is mapped back to the single page
// it changed.
function pageIndexFromElementId(id) {
  const match = String(id || '').match(/-(\d+)$/);
  return match ? Number(match[1]) : -1;
}

// Reads one page's fields back into the outline. The editor holds one input
// per field for every page, so syncing all of them on every keystroke meant
// hundreds of DOM lookups and a full rebuild of every page's bullet list per
// character typed; only the page that changed is touched now.
function syncOutlinePage(index) {
  if (!currentContent || !currentContent.outline) return;
  const page = currentContent.outline[index];
  if (!page) return;
  const titleEl = document.getElementById(`title-${index}`);
  const summaryEl = document.getElementById(`summary-${index}`);
  const contentEl = document.getElementById(`content-${index}`);
  const notesEl = document.getElementById(`notes-${index}`);
  if (titleEl) page.title = titleEl.value;
  if (summaryEl) page.summary = summaryEl.value.trim();
  if (contentEl) page.content = contentEl.value.split('\n').filter((c) => c.trim());
  if (notesEl) page.notes = notesEl.value.trim();
  const diagEl = document.getElementById(`diagram-kind-${index}`);
  const mermaidEl = document.getElementById(`mermaid-code-${index}`);
  if (diagEl) {
    const kind = diagEl.value;
    if (!kind) {
      delete page.diagram;
    } else if (kind === 'mermaid') {
      const code = (mermaidEl && mermaidEl.value.trim()) || (page.diagram && page.diagram.code) || 'flowchart LR\nA[步骤一] --> B[步骤二] --> C[步骤三]';
      page.diagram = { kind: 'mermaid', code };
    } else if (kind === 'infographic') {
      if (!page.diagram || page.diagram.kind !== 'infographic') delete page.diagram;
    } else {
      page.diagram = { ...(page.diagram && page.diagram.kind === kind ? page.diagram : {}), kind, nodes: [] };
    }
  }
}

function syncOutlineFromEditor() {
  if (!currentContent || !currentContent.outline) return;
  currentContent.outline.forEach((page, i) => syncOutlinePage(i));
}

async function generateFinalPPT() {
  if (!currentContent) {
    showError('请先生成内容');
    return;
  }
  const createPptBtn = document.getElementById('createPptBtn');
  syncOutlineFromEditor();

  hideError();
  setLoading(true, createPptBtn);
  updateProgress(10, '正在生成 PPT...');

  try {
    const result = await window.electronAPI.generatePPTWithImages({
      content: currentContent,
      themeId: currentThemeId || styleSelect.value,
      customPrimary: themes.custom?.primary || customThemePrimary,
      themeMode: currentThemeMode(),
      diagramStyle: currentDiagramStyle(),
      language: currentLanguage(),
      images: generatedImages,
      imageSvgs: generatedImageSvgs,
      topic: topicInput.value.trim()
    });

    if (result?.canceled) {
      updateProgress(100, '已取消保存');
      statusText.textContent = '已取消保存 PPT';
      return;
    }
    if (result.success && result.output) {
      updateProgress(100, 'PPT 生成完成!');
      showOutput(result.output);
      const warnCount = (result.warnings || []).length;
      statusText.textContent = warnCount
        ? `PPT 已生成 (${warnCount} 项警告，详见控制台)`
        : 'PPT 已生成!';
      if (warnCount) logWarn('PPT generation warnings:', result.warnings);
    } else {
      showError(result.error || 'PPT 生成失败');
    }
  } catch (err) {
    showError(err.message || '生成失败');
  } finally {
    setLoading(false, createPptBtn);
  }
}

previewArea.addEventListener('click', (e) => {
  if (e.target.closest('#editorStylePickerBtn')) openVisualStylePicker();
  if (e.target.closest('#generateImgBtn')) generateAllImages();
  if (e.target.closest('#fillImagesBtn')) generateAllImages({ onlyMissing: true });
  if (e.target.closest('#createPptBtn')) generateFinalPPT();
  if (e.target.closest('#repairOutlineBtn')) repairOutlineContent();
  if (e.target.closest('#critiqueOutlineBtn')) critiqueOutlineContent();
  if (e.target.closest('#critiqueVisualsBtn')) critiqueVisualsContent();
  const exportBtn = e.target.closest('#exportPdfBtn, #exportPngBtn');
  if (exportBtn) exportDeckWithFormat(exportBtn.id === 'exportPngBtn' ? 'png' : 'pdf', exportBtn);
  const reviseBtn = e.target.closest('[data-revise-index]');
  if (reviseBtn) revisePageContent(Number(reviseBtn.dataset.reviseIndex), reviseBtn);
  const pageOp = e.target.closest('[data-page-action]');
  if (pageOp) handlePageAction(pageOp.dataset.pageAction, Number(pageOp.dataset.actionIndex));
  if (e.target.closest('#addPageBtn')) handlePageAction('add', -1);
  if (e.target.closest('#cancelImgBtn')) cancelImageJob();
  if (e.target.closest('#importOutlineBtn')) importOutlineFromFile();
  if (e.target.closest('#exportJsonBtn')) exportOutlineToFile('json');
  if (e.target.closest('#exportMdBtn')) exportOutlineToFile('md');
  const regenBtn = e.target.closest('[data-regen-image]');
  if (regenBtn) regeneratePageImage(Number(regenBtn.dataset.regenImage), regenBtn);
  if (e.target.closest('#restoreDraftBtn')) restorePendingDraft().catch((err) => logWarn('恢复草稿失败:', err.message || err));
  if (e.target.closest('#discardDraftBtn')) discardPendingDraft();
});

async function exportDeckWithFormat(format, trigger) {
  if (!currentContent || !currentContent.outline) return;
  syncOutlineFromEditor();
  hideError();
  setLoading(true, trigger);
  updateProgress(5, format === 'pdf' ? '正在准备 PDF 导出...' : '正在准备 PNG 导出...');
  try {
    const result = await window.electronAPI.exportDeck({
      format,
      content: currentContent,
      themeId: currentThemeId || styleSelect.value,
      customPrimary: themes.custom?.primary || customThemePrimary,
      themeMode: currentThemeMode(),
      diagramStyle: currentDiagramStyle(),
      language: currentLanguage(),
      topic: topicInput.value.trim(),
      images: generatedImages
    });
    if (result?.canceled) {
      updateProgress(100, '已取消导出');
      statusText.textContent = '已取消导出';
      return;
    }
    if (!result?.success) {
      showError(result?.error || '导出失败');
      return;
    }
    updateProgress(100, format === 'pdf' ? 'PDF 导出完成!' : `已导出 ${result.count} 张 PNG 图片`);
    showOutput(result.output);
    statusText.textContent = format === 'pdf' ? 'PDF 已导出!' : `PNG 已导出（共 ${result.count} 张）`;
  } catch (err) {
    showError(err.message || '导出失败');
  } finally {
    setLoading(false, trigger);
  }
}

// Live preview: any edit to a slide title or bullet list asks the main process
// for fresh descriptors (debounced), then repaints every editor card.
previewArea.addEventListener('input', (e) => {
  const index = pageIndexFromElementId(e.target.id);
  if (index < 0) return;
  if (e.target.matches?.('input[id^="title-"], input[id^="summary-"], textarea[id^="content-"], textarea[id^="mermaid-code-"]')) {
    syncOutlinePage(index);
    schedulePreviewRefresh();
    scheduleDraftSave();
    updatePageImageUi(index);
  } else if (e.target.matches?.('textarea[id^="notes-"]')) {
    syncOutlinePage(index);
    scheduleDraftSave();
  }
});

previewArea.addEventListener('change', (e) => {
  const select = e.target.closest?.('.diagram-kind-select');
  if (!select) return;
  const index = Number(select.dataset.diagramIndex);
  const mermaidEl = document.getElementById(`mermaid-code-${index}`);
  if (mermaidEl) {
    const isMermaid = select.value === 'mermaid';
    mermaidEl.classList.toggle('d-none', !isMermaid);
    if (isMermaid && !mermaidEl.value.trim()) {
      mermaidEl.value = 'flowchart LR\nA[步骤一] --> B[步骤二] --> C[步骤三]';
    }
  }
  syncOutlinePage(index);
  schedulePreviewRefresh(0);
  scheduleDraftSave();
  updatePageImageUi(index);
});

previewArea.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || !e.target.matches?.('.revise-input')) return;
  e.preventDefault();
  const row = e.target.closest('.revise-row');
  const button = row?.querySelector('[data-revise-index]');
  if (button) button.click();
});

async function revisePageContent(index, trigger) {
  if (!currentContent || !currentContent.outline || !currentContent.outline[index]) return;
  syncOutlineFromEditor();
  const instruction = (document.getElementById(`revise-input-${index}`)?.value || '').trim();
  const apiKey = apiKeyInput.value.trim();
  if (!instruction) {
    showError('请先填写这一页的修改要求，例如：压缩成 3 条、标题更结论化');
    return;
  }
  if (!apiKey) {
    showError('请先在「模型服务」中填写 API Key 再进行 AI 改稿');
    return;
  }
  hideError();
  const pageNum = index + 1;
  const button = trigger || previewArea.querySelector(`[data-revise-index="${index}"]`);
  setLoading(true, button);
  statusText.textContent = `正在改写第 ${pageNum} 页...`;
  try {
    const result = await window.electronAPI.revisePage({
      topic: topicInput.value.trim(),
      direction: directionSelect?.value || 'auto',
      language: currentLanguage(),
      page: currentContent.outline[index],
      pageNum,
      instruction,
      apiKey,
      apiEndpoint: apiEndpointInput.value.trim(),
      modelName: modelNameInput.value.trim()
    });
    if (!result?.success || !result.page) {
      showError(result?.error || 'AI 改稿失败');
      return;
    }
    currentContent.outline[index] = result.page;
    delete generatedImages[index];
    delete generatedImageMeta[index];
    delete draftImageNames[index];
    renderEditablePages();
    statusText.textContent = `第 ${pageNum} 页已按指令改写，可继续编辑或重新生成配图`;
  } catch (err) {
    showError(err.message || 'AI 改稿失败');
  } finally {
    setLoading(false, button);
  }
}

function applyOutlineImages(nextImages, nextMeta) {
  Object.keys(generatedImages).forEach((key) => delete generatedImages[key]);
  if (nextImages && typeof nextImages === 'object') Object.assign(generatedImages, nextImages);
  Object.keys(generatedImageMeta).forEach((key) => delete generatedImageMeta[key]);
  if (nextMeta && typeof nextMeta === 'object') Object.assign(generatedImageMeta, nextMeta);
  // The stored file names belong to the pictures that were just replaced.
  Object.keys(draftImageNames).forEach((key) => delete draftImageNames[key]);
}

function hydrateImageMeta() {
  const outline = currentContent && currentContent.outline ? currentContent.outline : [];
  outline.forEach((pageData, index) => {
    const image = generatedImages[index];
    if (!image || generatedImageMeta[index]) return;
    const isLocalJpeg = typeof image === 'string' && image.startsWith('data:image/jpeg');
    generatedImageMeta[index] = {
      motif: String((pageData && pageData.visual) || ''),
      provider: isLocalJpeg ? 'local' : 'cloud',
      key: imageContentKey(index, pageData)
    };
  });
}

function realignedImageMeta(oldImages, oldMeta, nextImages) {
  const metaByImage = new Map();
  Object.keys(oldImages || {}).forEach((key) => {
    const meta = oldMeta && oldMeta[key];
    if (oldImages[key] && meta) metaByImage.set(oldImages[key], meta);
  });
  const nextMeta = {};
  Object.keys(nextImages || {}).forEach((key) => {
    const meta = metaByImage.get(nextImages[key]);
    if (meta) nextMeta[key] = meta;
  });
  return nextMeta;
}

function handlePageAction(action, index) {
  if (!currentContent || !currentContent.outline || !window.OutlineOps) return;
  syncOutlineFromEditor();
  const oldImages = { ...generatedImages };
  const oldMeta = { ...generatedImageMeta };
  const result = window.OutlineOps.applyAction(
    { outline: currentContent.outline, images: generatedImages },
    action,
    index
  );
  if (!result.ok) {
    statusText.textContent = result.error || '该操作未生效';
    return;
  }
  currentContent.outline = result.outline;
  applyOutlineImages(result.images, realignedImageMeta(oldImages, oldMeta, result.images));
  renderEditablePages();
  scheduleDraftSave();
  const messages = {
    add: '已在末尾添加新页，可继续编辑',
    delete: '已删除该页',
    duplicate: '已复制该页',
    up: '已上移该页',
    down: '已下移该页'
  };
  statusText.textContent = messages[action] || '大纲已更新';
  const focusEl = document.getElementById(`page-${result.focusIndex}`);
  if (focusEl && typeof focusEl.scrollIntoView === 'function') {
    focusEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
}

async function importOutlineFromFile() {
  hideError();
  try {
    const result = await window.electronAPI.importOutline();
    if (result?.canceled) return;
    if (!result?.success || !result.content) throw new Error(result?.error || '导入失败');
    currentContent = result.content;
    clearGeneratedImages();
    pendingDraft = null;
    removeDraftBanner();
    renderEditablePages();
    scheduleDraftSave(0);
    statusText.textContent = `已导入大纲：${result.fileName}（${currentContent.outline.length} 页）`;
  } catch (err) {
    showError(err.message || '导入大纲失败');
  }
}

async function exportOutlineToFile(format) {
  if (!currentContent || !currentContent.outline) return;
  syncOutlineFromEditor();
  hideError();
  try {
    const result = await window.electronAPI.exportOutline({ format, content: currentContent });
    if (result?.canceled) return;
    if (!result?.success) throw new Error(result?.error || '导出失败');
    showOutput(result.output);
    statusText.textContent = format === 'md' ? '大纲已导出为 Markdown' : '大纲已导出为 JSON';
  } catch (err) {
    showError(err.message || '导出大纲失败');
  }
}

// ---------- Local draft autosave / restore ----------
const DRAFT_SAVE_DELAY_MS = 900;
let draftTimer = null;
let pendingDraft = null;

function setDraftHint(text) {
  const el = document.getElementById('draftHint');
  if (el) el.textContent = text || '';
}

// Writes every illustration that is not on disk yet and returns the draft's
// reference map. The pictures themselves stay in memory; only their file
// names travel with the draft.
async function persistDraftImages() {
  const refs = {};
  const indexes = Object.keys(generatedImages);
  for (const key of indexes) {
    const index = Number(key);
    const dataUrl = generatedImages[key];
    if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) continue;
    const cached = draftImageNames[index];
    if (cached && cached.source === dataUrl) {
      refs[index] = cached.name;
      continue;
    }
    try {
      const result = await window.electronAPI.saveDraftImage(dataUrl);
      if (result?.success && result.name) {
        draftImageNames[index] = { name: result.name, source: dataUrl };
        refs[index] = result.name;
      }
    } catch (err) {
      logWarn('配图写入草稿失败:', err.message || err);
    }
  }
  return refs;
}

async function saveDraftNow() {
  if (!currentContent || !currentContent.outline) return;
  try {
    const imageRefs = await persistDraftImages();
    const result = await window.electronAPI.saveDraft({
      content: currentContent,
      imageRefs,
      imageMeta: { ...generatedImageMeta },
      themeId: currentThemeId || styleSelect.value,
      customPrimary: themes.custom?.primary || customThemePrimary,
      topic: topicInput.value.trim(),
      direction: directionSelect?.value || 'auto',
      language: currentLanguage(),
      savedAt: Date.now()
    });
    if (result?.success) {
      const time = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
      setDraftHint(`草稿已自动保存 ${time}${result.droppedImages ? '（配图未保存）' : ''}`);
    } else if (result?.error) {
      logWarn('草稿保存失败:', result.error);
    }
  } catch (err) {
    logWarn('草稿保存失败:', err.message || err);
  }
}

function scheduleDraftSave(delay = DRAFT_SAVE_DELAY_MS) {
  if (!currentContent || !currentContent.outline) return;
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => { saveDraftNow(); }, delay);
}

function formatDraftTime(timestamp) {
  const date = new Date(Number(timestamp) || Date.now());
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getMonth() + 1}月${date.getDate()}日 ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function removeDraftBanner() {
  const banner = previewArea.querySelector('.draft-banner');
  if (banner) banner.remove();
}

function renderDraftBanner(draft) {
  removeDraftBanner();
  const banner = document.createElement('div');
  banner.className = 'draft-banner';
  banner.setAttribute('role', 'status');
  banner.innerHTML = `
    <div class="draft-banner-text">
      <strong>发现未完成的草稿</strong>
      <span>${escapeHtml(formatDraftTime(draft.savedAt))} 自动保存 · 共 ${draft.content.outline.length} 页</span>
    </div>
    <div class="draft-banner-actions">
      <button type="button" class="btn btn-outline-primary btn-sm" id="restoreDraftBtn">恢复草稿</button>
      <button type="button" class="btn btn-quiet btn-sm" id="discardDraftBtn">忽略</button>
    </div>
  `;
  previewArea.prepend(banner);
}

// 旧版本在模型没有返回可用大纲时会落成「封面 / 目录 / 第 N 部分 + 内容要点 N」
// 占位草稿，这类草稿没有任何业务价值，恢复前直接识别并丢弃。
function isPlaceholderOutline(content) {
  const outline = content && Array.isArray(content.outline) ? content.outline : [];
  if (outline.length < 3) return false;
  const matched = outline.filter((page, index) => {
    const title = String(page.title || '').trim();
    const items = Array.isArray(page.content) ? page.content : [];
    const isTitleOk = index === 0
      ? title === '封面'
      : index === 1 ? title === '目录' : /^第\s*\d+\s*部分$/.test(title);
    if (!isTitleOk || items.length === 0) return false;
    return items.every((item) => /^内容要点\s*\d+$/.test(String(item).trim()));
  });
  return matched.length >= outline.length - 2;
}

async function restoreDraftOnStart() {
  if (currentContent) return;
  try {
    const result = await window.electronAPI.loadDraft();
    const draft = result?.draft;
    if (!draft || !draft.content || !Array.isArray(draft.content.outline) || draft.content.outline.length === 0) {
      return;
    }
    if (isPlaceholderOutline(draft.content)) {
      logWarn('检测到占位大纲草稿，已忽略并清理');
      await window.electronAPI.clearDraft();
      return;
    }
    pendingDraft = draft;
    renderDraftBanner(draft);
  } catch (err) {
    logWarn('读取草稿失败:', err.message || err);
  }
}

// Reads the illustrations a draft refers to back from disk. Drafts written by
// an older build embedded the pictures inline, so both shapes are accepted.
async function loadDraftImages(draft) {
  const images = {};
  const refs = draft.imageRefs;
  if (refs && typeof refs === 'object') {
    for (const [key, name] of Object.entries(refs)) {
      try {
        const result = await window.electronAPI.readDraftImage(name);
        if (result?.success && result.dataUrl) images[key] = result.dataUrl;
      } catch (err) {
        logWarn('读取草稿配图失败:', err.message || err);
      }
    }
    return images;
  }
  if (draft.images && typeof draft.images === 'object') return { ...draft.images };
  return images;
}

async function restorePendingDraft() {
  if (!pendingDraft) return;
  const draft = pendingDraft;
  pendingDraft = null;
  currentContent = draft.content;
  const images = await loadDraftImages(draft);
  Object.keys(draftImageNames).forEach((key) => delete draftImageNames[key]);
  applyOutlineImages(images, draft.imageMeta || {});
  hydrateImageMeta();
  if (draft.topic) topicInput.value = draft.topic;
  if (directionSelect && draft.direction && DIRECTION_HINTS[draft.direction]) {
    directionSelect.value = draft.direction;
    updateDirectionHint();
  }
  if (languageSelect && (draft.language === 'zh' || draft.language === 'en' || draft.language === 'auto')) {
    languageSelect.value = draft.language;
  }
  const themeId = draft.themeId || 'corporate';
  if (themes[themeId]) {
    selectTheme(themeId, null, { redrawImages: false });
  } else if (themeId === 'custom' && draft.customPrimary) {
    customThemePrimary = draft.customPrimary;
    if (customThemeColor) customThemeColor.value = `#${draft.customPrimary.replace(/^#/, '')}`;
    applyCustomTheme(draft.customPrimary).catch((err) => logWarn('恢复自定义配色失败:', err));
  }
  removeDraftBanner();
  renderEditablePages();
  statusText.textContent = `已恢复草稿（第 ${currentContent.outline.length} 页）`;
  scheduleDraftSave(0);
}

async function discardPendingDraft() {
  pendingDraft = null;
  removeDraftBanner();
  setDraftHint('');
  try {
    await window.electronAPI.clearDraft();
    statusText.textContent = '已忽略上次草稿';
  } catch (err) {
    logWarn('清除草稿失败:', err.message || err);
  }
}
