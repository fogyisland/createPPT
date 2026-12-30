/* The live 16:9 preview: the descriptors, the repainting of the changed
slides and the rendering of the editor pages. */

let previewModel = null;
let previewTimer = null;
let previewSeq = 0;

function previewContext() {
  return {
    themeId: currentThemeId || styleSelect.value,
    customPrimary: themes.custom?.primary || customThemePrimary,
    themeMode: currentThemeMode(),
    diagramStyle: currentDiagramStyle(),
    topic: topicInput.value.trim(),
    language: currentLanguage()
  };
}

themeModeToggle?.addEventListener('change', () => {
  updateThemeModeLabel();
  window.electronAPI?.saveSettings?.({ themeMode: currentThemeMode() }).catch(() => {});
  schedulePreviewRefresh(0);
});

diagramStyleToggle?.addEventListener('change', () => {
  updateDiagramStyleLabel();
  window.electronAPI?.saveSettings?.({ diagramStyle: currentDiagramStyle() }).catch(() => {});
  schedulePreviewRefresh(0);
});

// A slide is only repainted when its descriptor, the theme or its picture
// actually changed. Repainting every slide on every keystroke re-decoded all
// images and re-parsed every chart, even when a single title had changed.
const previewHostSignatures = new WeakMap();

function hashString(value) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function paintPreviewHosts() {
  if (!previewModel || !window.SlidePreview) return;
  const byIndex = new Map();
  for (const slide of previewModel.slides) {
    if (slide && slide.outlineIndex !== undefined) byIndex.set(slide.outlineIndex, slide);
  }
  const themeKey = hashString(JSON.stringify(previewModel.theme || {}));
  previewArea.querySelectorAll('.slide-preview-host').forEach((host) => {
    const index = Number(host.dataset.outlineIndex);
    const descriptor = byIndex.get(index);
    const slideKey = descriptor ? hashString(JSON.stringify(descriptor)) : 'none';
    const image = descriptor ? generatedImages[descriptor.outlineIndex] : '';
    const imageKey = image ? `${image.length}:${hashString(image)}` : '';
    const signature = `${slideKey}:${themeKey}:${imageKey}`;
    if (previewHostSignatures.get(host) === signature) return;
    previewHostSignatures.set(host, signature);
    window.SlidePreview.renderInto(host, descriptor, previewModel, generatedImages);
  });
}

async function refreshSlidePreview() {
  if (!currentContent || !currentContent.outline) return;
  if (!window.electronAPI?.getPreviewModel || !window.SlidePreview) return;
  // The model is already in sync with the editor: every keystroke updates the
  // page it touched, and every other path rebuilds the editor from the model.
  // Re-reading the whole document here would undo that work on every preview.
  const seq = ++previewSeq;
  const result = await window.electronAPI.getPreviewModel({
    ...previewContext(),
    content: currentContent,
    imageIndexes: Object.keys(generatedImages).map(Number)
  });
  if (seq !== previewSeq) return;
  if (!result?.success || !result.model) {
    logWarn('Preview model unavailable:', result?.error || '未知原因');
    return;
  }
  previewModel = result.model;
  const outlineLength = currentContent && currentContent.outline ? currentContent.outline.length : 0;
  previewImageSupport = collectImageSupport(previewModel, outlineLength);
  paintPreviewHosts();
  updateAllPageImageUi();
  reportDiagramErrors(previewModel);
}

// A page whose diagram could not be drawn looks empty; say why instead.
function reportDiagramErrors(model) {
  const slides = model && Array.isArray(model.slides) ? model.slides : [];
  const broken = slides.filter((slide) => slide && slide.diagramError);
  if (!broken.length) {
    clearDiagramError();
    return;
  }
  const first = broken[0];
  const page = first.pageNum || first.outlineIndex + 1;
  const message = `第 ${page} 页的图示无法绘制：${first.diagramError}`;
  setDiagramError(message);
}

let diagramErrorTimer = null;

function setDiagramError(message) {
  const el = document.getElementById('diagramHint');
  if (el) {
    el.textContent = message;
    el.classList.remove('d-none');
  }
  clearTimeout(diagramErrorTimer);
  diagramErrorTimer = setTimeout(clearDiagramError, 12000);
}

function clearDiagramError() {
  const el = document.getElementById('diagramHint');
  if (el) {
    el.textContent = '';
    el.classList.add('d-none');
  }
}

function schedulePreviewRefresh(delay = 140) {
  if (!currentContent || !window.electronAPI?.getPreviewModel) return;
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => {
    refreshSlidePreview().catch((err) => logWarn('Slide preview refresh failed:', err));
  }, delay);
}

async function repairOutlineContent() {
  if (!currentContent || !currentContent.outline) return;
  syncOutlineFromEditor();
  const repairBtn = document.getElementById('repairOutlineBtn');
  const apiKey = apiKeyInput.value.trim();
  if (!apiKey) { showError('请先填写 API Key 再进行 AI 质检修复'); return; }
  hideError();
  setLoading(true, repairBtn);
  statusText.textContent = '正在质检并修复内容...';
  try {
    const result = await window.electronAPI.repairContent({
      topic: topicInput.value.trim(),
      direction: directionSelect?.value || 'auto',
      language: currentLanguage(),
      content: currentContent,
      apiKey,
      apiEndpoint: apiEndpointInput.value.trim(),
      modelName: modelNameInput.value.trim()
    });
    if (!result.success) { showError(result.error || 'AI 修复失败'); return; }
    if (!result.repaired) { statusText.textContent = '质检通过，无需修复'; return; }
    currentContent = result.content;
    clearGeneratedImages();
    renderEditablePages();
    const count = (result.repairedPages || []).length;
    const remaining = (result.warnings || []).length;
    statusText.textContent = remaining
      ? `AI 已重写 ${count} 页，仍有 ${remaining} 项警告（详见控制台）`
      : `AI 已重写 ${count} 页，质检全部通过`;
    if (remaining) logWarn('Outline QA warnings after repair:', result.warnings);
  } catch (err) {
    showError(err.message || 'AI 修复失败');
  } finally {
    setLoading(false, repairBtn);
  }
}

// Deck-level critique: does the deck argue anything? The pages the critic
// names are shown with the reason, and the existing repair loop can rewrite
// them.
async function critiqueOutlineContent() {
  if (!currentContent || !currentContent.outline) return;
  syncOutlineFromEditor();
  const critiqueBtn = document.getElementById('critiqueOutlineBtn');
  const apiKey = apiKeyInput.value.trim();
  if (!apiKey) { showError('请先填写 API Key 再进行叙事体检'); return; }
  hideError();
  setLoading(true, critiqueBtn);
  statusText.textContent = '正在检查整份演示的论证...';
  try {
    const result = await window.electronAPI.critiqueOutline({
      topic: topicInput.value.trim(),
      direction: directionSelect?.value || 'auto',
      language: currentLanguage(),
      content: currentContent,
      apiKey,
      apiEndpoint: apiEndpointInput.value.trim(),
      modelName: modelNameInput.value.trim()
    });
    if (!result.success) { showError(result.error || '叙事体检失败'); return; }
    const issues = result.issues || [];
    if (!issues.length) {
      const thesis = (result.commitment && result.commitment.thesis) || '';
      statusText.textContent = thesis ? `叙事体检通过：${thesis}` : '叙事体检通过，未发现论证问题';
      return;
    }
    const lines = issues.map((issue) => `第 ${issue.page} 页${issue.severity === 'high' ? '（严重）' : ''}：${issue.message}`);
    showError(`叙事体检发现 ${issues.length} 处问题：\n${lines.join('\n')}`);
    statusText.textContent = `叙事体检发现 ${issues.length} 处问题（详见左侧提示）`;
    logWarn('Narrative critique:', issues);
  } catch (err) {
    showError(err.message || '叙事体检失败');
  } finally {
    setLoading(false, critiqueBtn);
  }
}

// Visual critique: the slides are rendered and shown to a model that can
// see them. Needs a vision capable chat endpoint.
async function critiqueVisualsContent() {
  if (!currentContent || !currentContent.outline) return;
  syncOutlineFromEditor();
  const critiqueBtn = document.getElementById('critiqueVisualsBtn');
  const apiKey = apiKeyInput.value.trim();
  if (!apiKey) { showError('请先填写 API Key 再进行视觉体检'); return; }
  hideError();
  setLoading(true, critiqueBtn);
  statusText.textContent = '正在渲染幻灯片并做视觉检查...';
  try {
    const result = await window.electronAPI.critiqueVisuals({
      topic: topicInput.value.trim(),
      content: currentContent,
      apiKey,
      apiEndpoint: apiEndpointInput.value.trim(),
      modelName: modelNameInput.value.trim(),
      themeId: currentThemeId || styleSelect.value,
      customPrimary: themes.custom?.primary || customThemePrimary,
      themeMode: currentThemeMode(),
      diagramStyle: currentDiagramStyle()
    });
    if (!result.success) { showError(result.error || '视觉体检失败'); return; }
    const issues = result.issues || [];
    if (!issues.length) {
      statusText.textContent = `视觉体检通过（检查了 ${result.shots || 0} 页）`;
      return;
    }
    const lines = issues.map((issue) => `第 ${issue.page} 页${issue.severity === 'high' ? '（严重）' : ''}：${issue.message}`);
    showError(`视觉体检发现 ${issues.length} 处问题：\n${lines.join('\n')}`);
    statusText.textContent = `视觉体检发现 ${issues.length} 处问题（详见左侧提示）`;
    logWarn('Visual critique:', issues);
  } catch (err) {
    showError(err.message || '视觉体检失败');
  } finally {
    setLoading(false, critiqueBtn);
  }
}

function renderEditablePages() {
  if (!currentContent || !currentContent.outline) return;
  const outline = currentContent.outline;

  previewArea.innerHTML = `
    <div class="editor-container">
      <div class="editor-header">
        <div class="editor-heading">
          <span class="editor-kicker">正在编辑大纲</span>
          <strong class="editor-title">${escapeHtml(currentContent.title || '未命名演示')}</strong>
        </div>
        <div class="editor-actions">
          <button id="repairOutlineBtn" class="btn btn-outline-secondary btn-sm" type="button" title="自动检查内容问题（占位文本、标题过长、要点过多等），只重写有问题的页面">AI 质检修复</button>
          <button id="critiqueOutlineBtn" class="btn btn-outline-secondary btn-sm" type="button" title="检查整份演示的论证是否成立：论点是否回收、叙事主线是否完整、每页是否支撑上一页">叙事体检</button>
          <button id="critiqueVisualsBtn" class="btn btn-outline-secondary btn-sm" type="button" title="把渲染出来的幻灯片交给支持视觉的模型检查：文字溢出、留白失衡、版式重复">视觉体检</button>
          <button id="editorStylePickerBtn" class="btn btn-outline-primary btn-sm" type="button" title="点击弹出并自由组合 18 种 3D 配图风格">配图风格：${escapeHtml(visualStyleSummary())}</button>
          <button id="generateImgBtn" class="btn btn-outline-primary btn-sm" type="button" title="按当前配色生成配图，可在设置中切换本地生图 / 基于云端 AI 生图">生成配图</button>
          <button id="fillImagesBtn" class="btn btn-outline-primary btn-sm" type="button" title="只补齐还没有配图的页面，已配图的页面保持不动">补齐缺图</button>
          <button id="createPptBtn" class="btn btn-success btn-sm" type="button">生成 PPT</button>
        </div>
      </div>
      <div class="editor-subbar">
        <button id="exportPdfBtn" class="btn btn-quiet btn-sm" type="button" title="按当前 16:9 预览导出 PDF 文档">导出 PDF</button>
        <button id="exportPngBtn" class="btn btn-quiet btn-sm" type="button" title="按当前 16:9 预览逐页导出 PNG 图片（保存到所选文件名所在的文件夹）">导出 PNG</button>
        <button id="importOutlineBtn" class="btn btn-quiet btn-sm" type="button" title="从 JSON / Markdown 文件导入大纲并替换当前大纲">导入大纲</button>
        <button id="exportJsonBtn" class="btn btn-quiet btn-sm" type="button" title="把当前大纲导出为 JSON 文件">导出 JSON</button>
        <button id="exportMdBtn" class="btn btn-quiet btn-sm" type="button" title="把当前大纲导出为 Markdown 文件">导出 MD</button>
        <button id="addPageBtn" class="btn btn-quiet btn-sm" type="button" title="在末尾新增一个内容页">＋ 添加页</button>
        <button id="helpBtn" class="btn btn-quiet btn-sm" type="button" data-open-help="编辑器 · 每一页能改什么" title="打开使用说明">帮助</button>
        <button id="cancelImgBtn" class="btn btn-outline-danger btn-sm d-none" type="button" title="停止继续生成剩余的配图">取消配图</button>
        <span id="draftHint" class="draft-hint" role="status"></span>
      <span id="diagramHint" class="diagram-hint d-none" role="status"></span>
      </div>
      <div class="pages-editor">
        ${outline.map((page, i) => {
          const image = generatedImages[i];
          const isTocPage = isTocOutlineIndex(i);
          const supported = previewImageSupport[i] !== false;
          const placeholder = isTocPage
            ? '目录页自动排版，无需配图'
            : supported
              ? '点击「生成配图」或本页「重绘配图」绘制该页插画'
              : '本页为数据图表或章节版式，自动保留原排版，无需配图';
          const imageAlt = page.title ? `${page.title} 配图` : '配图';
          return `
            <div class="page-editor-item" id="page-${i}">
              <div class="page-preview-card">
                <div class="page-header">
                  <span class="page-index">${String(i + 1).padStart(2, '0')}</span>
                  <div class="page-header-side">
                    <span class="page-num">第 ${i + 1} 页</span>
                    ${renderPageOps(outline, i)}
                  </div>
                </div>
                <div class="page-body page-body-split">
                  <div class="page-fields">
                    <label for="title-${i}">标题</label>
                    <input type="text" id="title-${i}" class="form-control form-control-sm" value="${escapeHtml(page.title || '')}">
                    <label for="summary-${i}">内容主旨（标题下方主旨框的一句话核心判断）</label>
                    <input type="text" id="summary-${i}" class="form-control form-control-sm" value="${escapeHtml(page.summary || '')}" placeholder="${i === 0 ? '封面副标题' : i === 1 ? '目录页可留空' : '例如：AI 正从工具试点进入规模化交付阶段'}">
                    <label for="content-${i}">内容（每行一个要点）</label>
                    <textarea id="content-${i}" class="form-control form-control-sm" rows="3">${escapeHtml((page.content || []).join('\n'))}</textarea>
                    <label for="notes-${i}">演讲备注（可选，写入 PowerPoint 备注）</label>
                    <textarea id="notes-${i}" class="form-control form-control-sm" rows="2" placeholder="留空将根据本页标题与要点自动生成">${escapeHtml(page.notes || '')}</textarea>
                    ${i > 0 && !isTocPage ? `
                    <label for="diagram-kind-${i}">语义图示（可选，覆盖自动版式）</label>
                    <select id="diagram-kind-${i}" class="form-select form-select-sm diagram-kind-select" data-diagram-index="${i}">
                      ${[
                        ['', '自动识别（按标题与内容）'],
                        ['cycle', '闭环 / 飞轮 (cycle)'],
                        ['hub', '中心辐射 (hub)'],
                        ['quadrant', '四象限矩阵 (quadrant)'],
                        ['venn', '维恩交集 (venn)'],
                        ['tree', '组织 / 拆解树 (tree)'],
                        ['stairs', '阶梯演进 (stairs)'],
                        ['pyramid', '金字塔 (pyramid)'],
                        ['pillars', '支柱体系 (pillars)'],
                        ['zigzag', '交错里程碑 (zigzag)'],
                        ['versus', '双侧对比 (versus)'],
                        ['grid', '多维网格 (grid)'],
                        ['mermaid', 'Mermaid 流程图 / 时序图'],
                        ...(page.diagram && page.diagram.kind === 'infographic' ? [['infographic', 'AntV 信息图 (infographic)']] : [])
                      ].map(([val, text]) => `<option value="${val}"${(page.diagram?.kind || '') === val ? ' selected' : ''}>${text}</option>`).join('')}
                    </select>
                    <textarea id="mermaid-code-${i}" class="form-control form-control-sm mt-1${page.diagram?.kind === 'mermaid' ? '' : ' d-none'}" rows="3" placeholder="flowchart LR&#10;A[输入] --> B[处理] --> C[输出]">${escapeHtml(page.diagram?.kind === 'mermaid' ? (page.diagram.code || '') : '')}</textarea>` : ''}
                    <label for="revise-input-${i}">AI 优化本页（输入修改要求，回车即可改写）</label>
                    <div class="revise-row">
                      <input type="text" id="revise-input-${i}" class="form-control form-control-sm revise-input" placeholder="例如：压缩成 3 条；标题改成结论句">
                      <button type="button" class="btn btn-outline-primary btn-sm" data-revise-index="${i}">AI 改写</button>
                    </div>
                    <div class="image-label-row">
                      <label>配图</label>
                      <span id="image-stale-${i}" class="image-stale-tag d-none" role="status"></span>
                      ${isTocPage ? '' : `<button type="button" class="btn btn-quiet btn-xs" data-regen-image="${i}" title="只重新生成这一页的配图" ${supported ? '' : 'disabled'}>重绘配图</button>`}
                    </div>
                    <div id="img-page-${i}" class="page-image-container ${image ? '' : 'placeholder'}">
                      ${image
                        ? `<img src="${escapeHtml(image)}" class="page-image" alt="${escapeHtml(imageAlt)}">`
                        : `<span class="placeholder-text">${placeholder}</span>`}
                    </div>
                  </div>
                  <div class="slide-preview-host" data-outline-index="${i}" aria-label="第 ${i + 1} 页实时预览"></div>
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
  cachePageUiRefs();
  updateAllPageImageUi();
  schedulePreviewRefresh(0);
  scheduleDraftSave();
}

function renderPageOps(outline, index) {
  if (!window.OutlineOps || !window.OutlineOps.isContentIndex(outline, index)) return '';
  const start = window.OutlineOps.contentStartIndex(outline);
  const isFirst = index <= start;
  const isLast = index >= outline.length - 1;
  const num = index + 1;
  return `
    <div class="page-ops" role="group" aria-label="第 ${num} 页操作">
      <button type="button" class="page-op" data-page-action="up" data-action-index="${index}" title="上移这一页" aria-label="上移第 ${num} 页" ${isFirst ? 'disabled' : ''}>上移</button>
      <button type="button" class="page-op" data-page-action="down" data-action-index="${index}" title="下移这一页" aria-label="下移第 ${num} 页" ${isLast ? 'disabled' : ''}>下移</button>
      <button type="button" class="page-op" data-page-action="duplicate" data-action-index="${index}" title="复制这一页" aria-label="复制第 ${num} 页">复制</button>
      <button type="button" class="page-op page-op-danger" data-page-action="delete" data-action-index="${index}" title="删除这一页" aria-label="删除第 ${num} 页">删除</button>
    </div>
  `;
}

function setLoading(loading, btn) {
  if (!btn) return;
  if (loading) {
    btn.disabled = true;
    btn.dataset.originalText = btn.innerHTML;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> 处理中...';
  } else {
    btn.disabled = false;
    btn.innerHTML = btn.dataset.originalText || btn.innerHTML;
  }
}

function updateProgress(percent, text) {
  progressBar.style.width = `${percent}%`;
  progressText.textContent = text;
  progressArea.classList.remove('d-none');
}

function showError(message) {
  errorArea.classList.remove('d-none');
  errorText.textContent = message;
}

function hideError() {
  errorArea.classList.add('d-none');
}

function showOutput(filePath) {
  outputArea.classList.remove('d-none');
  outputPath.textContent = filePath;
}

generateBtn.addEventListener('click', generateContent);
