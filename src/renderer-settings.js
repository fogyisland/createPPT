/* The language, the content direction and the reference document: the
state and the hints of the create panel. */

function currentLanguage() {
  const value = languageSelect?.value || 'auto';
  return value === 'zh' || value === 'en' ? value : 'auto';
}

// How much text a page may carry. The main process turns this into the
// density rule that goes into the outline prompt.
function currentDensity() {
  const value = densitySelect?.value || 'standard';
  return value === 'concise' || value === 'text-heavy' ? value : 'standard';
}

// The slide transition written into the PPTX after it was generated.
function currentTransition() {
  return transitionSelect?.value || 'morph';
}
const generatedImages = {};
// Per-page illustration metadata: { motif, provider: 'local'|'cloud', key }.
// `key` fingerprints the page copy + theme at generation time so the UI can
// flag "stale" art after edits or theme switches without extra hashing.
const generatedImageMeta = {};
// The vector counterpart of each local illustration. The raster stays the
// fallback for WPS and old PowerPoint, the SVG is what the PPTX embeds.
const generatedImageSvgs = {};
// File name of the illustration once it has been written to the draft folder.
// The draft document references the pictures by name instead of embedding
// megabytes of base64 on every autosave. The source data URL is kept next to
// the name so a redrawn picture is written again instead of reusing the name
// of the picture it replaced.
const draftImageNames = {};
// Bumped for every batch run so repeated "生成配图" clicks draw new artwork.
let imageRunVariant = 0;
let previewImageSupport = {};
let themeRedrawSeq = 0;

const IMAGE_MODE_HINTS = {
  shared: '共用「模型服务」的 Endpoint 与 API Key，生图地址自动推导（该网关需支持 OpenAI images/generations）。',
  independent: '为生图单独配置 Endpoint 与 API Key，与模型服务互不影响。'
};

const IMAGE_MODEL_HINTS = {
  shared: '必填：支持生图的模型名称（如 gpt-image-1 / image-01），不能留空沿用对话模型',
  independent: '模型名称（如 gpt-image-1 / image-01），不是 API Key'
};

const IMAGE_PROVIDER_HINTS = {
  local: '使用内置 Chromium 在本地绘制主题色矢量插画，无需生图 API 与密钥。',
  cloud: '基于云端 AI 生图：调用支持 OpenAI images/generations 的生图服务；对话类网关无法生图，请改用本地生图。'
};

const DIRECTION_HINTS = {
  auto: '按主题自动匹配受众、语气与叙事结构',
  executive: '面向决策层：结论先行、数据支撑、落到决策请求',
  review: '面向上级与团队：目标—结果—归因—改进',
  training: '面向学员：由浅入深、步骤示范、案例 + 练习',
  pitch: '面向投资人或合作方：痛点—方案—市场—进展—诉求',
  launch: '面向用户与媒体：痛点—亮相—亮点—场景—行动',
  academic: '面向评审专家：背景—方法—结果—讨论—结论',
  proposal: '面向评审或甲方：必要性—方案—进度—预算—风险',
  marketing: '面向客户与渠道：机会—价值—差异化—案例—合作'
};

function updateDirectionHint() {
  if (!directionDesc || !directionSelect) return;
  directionDesc.textContent = DIRECTION_HINTS[directionSelect.value] || DIRECTION_HINTS.auto;
}

directionSelect?.addEventListener('change', () => {
  updateDirectionHint();
  window.electronAPI.saveSettings({ contentDirection: directionSelect.value })
    .catch((err) => logWarn('保存内容方向失败:', err.message || err));
});

const REFERENCE_PROMPT_CHARS = 12000;

let referenceDoc = null;

function showReferenceError(message) {
  if (!referenceError) return;
  referenceError.textContent = message || '';
  referenceError.classList.toggle('d-none', !message);
}

function renderReferenceState() {
  if (!referenceChip) return;
  const hasDoc = Boolean(referenceDoc);
  referenceChip.classList.toggle('d-none', !hasDoc);
  if (!hasDoc) return;
  referenceName.textContent = referenceDoc.fileName;
  referenceName.title = referenceDoc.fileName;
  const chars = Number(referenceDoc.chars || referenceDoc.text.length || 0);
  const countLabel = `${chars.toLocaleString('zh-CN')} 字`;
  const excerptNote = chars > REFERENCE_PROMPT_CHARS ? `（AI 读取前 ${REFERENCE_PROMPT_CHARS.toLocaleString('zh-CN')} 字）` : '';
  referenceMeta.textContent = `${referenceDoc.kind || '文档'} · ${countLabel}${excerptNote}`;
}

referencePickBtn?.addEventListener('click', async () => {
  showReferenceError('');
  const originalLabel = referencePickBtn.textContent;
  referencePickBtn.disabled = true;
  referencePickBtn.textContent = '解析中...';
  try {
    const result = await window.electronAPI.pickReferenceFile();
    if (result?.canceled) return;
    if (!result?.success) throw new Error(result?.error || '文件解析失败');
    referenceDoc = {
      fileName: result.fileName,
      kind: result.kind,
      chars: result.chars,
      text: result.text
    };
    if (!topicInput.value.trim()) {
      topicInput.value = result.fileName.replace(/\.[^.]+$/, '');
    }
    renderReferenceState();
  } catch (err) {
    showReferenceError(err.message || '文件解析失败');
  } finally {
    referencePickBtn.disabled = false;
    referencePickBtn.textContent = originalLabel;
  }
});

referenceClearBtn?.addEventListener('click', () => {
  referenceDoc = null;
  showReferenceError('');
  renderReferenceState();
});

// Page range slider
pageRange.addEventListener('input', () => {
  pageCount.textContent = pageRange.value;
});

temperatureInput?.addEventListener('input', () => {
  tempValue.textContent = temperatureInput.value;
});
