const topicInput = document.getElementById('topicInput');
const directionSelect = document.getElementById('directionSelect');
const directionDesc = document.getElementById('directionDesc');
const referencePickBtn = document.getElementById('referencePickBtn');
const referenceClearBtn = document.getElementById('referenceClearBtn');
const referenceChip = document.getElementById('referenceChip');
const referenceName = document.getElementById('referenceName');
const referenceMeta = document.getElementById('referenceMeta');
const referenceError = document.getElementById('referenceError');
const styleSelect = document.getElementById('styleSelect');
const pageRange = document.getElementById('pageRange');
const pageCount = document.getElementById('pageCount');
const generateBtn = document.getElementById('generateBtn');
const progressArea = document.getElementById('progressArea');
const progressBar = document.getElementById('progressBar');
const progressText = document.getElementById('progressText');
const errorArea = document.getElementById('errorArea');
const errorText = document.getElementById('errorText');
const previewArea = document.getElementById('previewArea');
const outputArea = document.getElementById('outputArea');
const outputPath = document.getElementById('outputPath');
const statusText = document.getElementById('statusText');
const themeGrid = document.getElementById('themeGrid');
const currentThemeName = document.getElementById('currentThemeName');
const recommendThemeBtn = document.getElementById('recommendThemeBtn');
const themeRecommendHint = document.getElementById('themeRecommendHint');
const customThemeColor = document.getElementById('customThemeColor');
const applyCustomThemeBtn = document.getElementById('applyCustomThemeBtn');
const templateSelect = document.getElementById('templateSelect');
const templateDesc = document.getElementById('templateDesc');
const templatePptxBtn = document.getElementById('templatePptxBtn');
const languageSelect = document.getElementById('languageSelect');

// Settings elements
const apiEndpointInput = document.getElementById('apiEndpoint');
const modelNameInput = document.getElementById('modelName');
const fetchModelsBtn = document.getElementById('fetchModelsBtn');
const modelList = document.getElementById('modelList');
const modelFetchStatus = document.getElementById('modelFetchStatus');
const apiKeyInput = document.getElementById('apiKey');
const temperatureInput = document.getElementById('temperature');
const tempValue = document.getElementById('tempValue');
const maxTokensInput = document.getElementById('maxTokens');
const reasoningEffortSelect = document.getElementById('reasoningEffort');
const REASONING_EFFORT_VALUES = ['none', 'minimal', 'low', 'medium', 'high', 'default'];
const outputPathSetting = document.getElementById('outputPathSetting');
const selectOutputBtn = document.getElementById('selectOutputBtn');
const saveSettingsBtn = document.getElementById('saveSettingsBtn');
const saveSuccess = document.getElementById('saveSuccess');

// Image settings (local renderer vs cloud API)
const imageApiEndpointInput = document.getElementById('imageApiEndpoint');
const imageApiKeyInput = document.getElementById('imageApiKey');
const imageModelInput = document.getElementById('imageModel');
const imageModelHint = document.getElementById('imageModelHint');
const imageProviderToggle = document.getElementById('imageProviderToggle');
const imageProviderHint = document.getElementById('imageProviderHint');
const imageLocalInfo = document.getElementById('imageLocalInfo');
const localVisualStyleSelect = document.getElementById('localVisualStyle');
const aiDynamicSvgToggle = document.getElementById('aiDynamicSvgToggle');
const themeModeToggle = document.getElementById('themeModeToggle');
const themeModeBadge = document.getElementById('themeModeBadge');

function currentThemeMode() {
  return themeModeToggle?.checked ? 'dark' : 'light';
}

function updateThemeModeLabel() {
  if (themeModeBadge) {
    themeModeBadge.textContent = currentThemeMode() === 'dark' ? '深色系' : '浅色系';
  }
}
const imageCloudConfig = document.getElementById('imageCloudConfig');
const imageModeToggle = document.getElementById('imageModeToggle');
const imageModeHint = document.getElementById('imageModeHint');
const imageSharedFields = document.getElementById('imageSharedFields');
const imageIndependentFields = document.getElementById('imageIndependentFields');
const sharedEndpointPreview = document.getElementById('sharedEndpointPreview');
const sharedKeyPreview = document.getElementById('sharedKeyPreview');
const sharedModelPreview = document.getElementById('sharedModelPreview');
const sharedImageUrlPreview = document.getElementById('sharedImageUrlPreview');

// Module state
const themes = {
  corporate: { id: 'corporate', name: '企业蓝', primary: '0288D1', secondary: '01579B' },
  midnight: { id: 'midnight', name: '午夜蓝', primary: '1A237E', secondary: '000051' },
  emerald: { id: 'emerald', name: '翡翠绿', primary: '00695C', secondary: '004D40' },
  forest: { id: 'forest', name: '森林绿', primary: '2E7D32', secondary: '1B5E20' },
  minimal: { id: 'minimal', name: '极简白', primary: '212121', secondary: '424242' },
  nordic: { id: 'nordic', name: '北欧灰', primary: '546E7A', secondary: '37474F' },
  peach: { id: 'peach', name: '蜜桃粉', primary: 'E91E63', secondary: 'C2185B' },
  lavender: { id: 'lavender', name: '薰衣草', primary: '7E57C2', secondary: '5E35B1' },
  gradient: { id: 'gradient', name: '渐变炫彩', primary: '667EEA', secondary: '764BA2' },
  sunset: { id: 'sunset', name: '日落橙', primary: 'FF6D00', secondary: 'E65100' },
  ocean: { id: 'ocean', name: '海洋蓝', primary: '0277BD', secondary: '01579B' },
  coral: { id: 'coral', name: '珊瑚红', primary: 'F44336', secondary: 'C62828' },
  gold: { id: 'gold', name: '香槟金', primary: 'C9A227', secondary: '8B6914' },
  burgundy: { id: 'burgundy', name: '勃艮第红', primary: '880E4F', secondary: '560027' },
  slate: { id: 'slate', name: '石墨灰', primary: '455A64', secondary: '263238' },
  teal: { id: 'teal', name: '青碧色', primary: '00897B', secondary: '004D40' },
  mango: { id: 'mango', name: '芒果黄', primary: 'F9A825', secondary: 'F57F17' },
  violet: { id: 'violet', name: '紫罗兰', primary: '8E24AA', secondary: '6A1B9A' },
  mint: { id: 'mint', name: '薄荷绿', primary: '43A047', secondary: '2E7D32' }
};

let currentThemeId = 'corporate';
let currentContent = null;
let currentImageConfigMode = 'shared';
let currentImageProvider = 'local';
let customThemePrimary = '';
let templates = [];
let savedTemplateId = '';
const DEFAULT_TEMPLATE_HINT = '选择模板会同时套用推荐配色、内容方向与建议页数。';

const VISUAL_STYLE_GROUPS = [
  {
    id: 'tech',
    label: '科技与未来',
    styles: [
      { id: 'studio3d', label: '3D 深邃空间', desc: '深色棚拍光影 + 立体投影' },
      { id: 'neon', label: '暗夜霓虹线框', desc: '黑曜石底 + 透视激光网格' },
      { id: 'blueprint', label: '3D 精密蓝图', desc: '工程制图网格 + 标尺圆环' },
      { id: 'metallic', label: '液态金属光泽', desc: '高反光金属渐变 + 暗调舞台' },
      { id: 'cybergrid', label: '赛博矩阵光束', desc: '暗紫电光 + 高密科技矩阵' }
    ]
  },
  {
    id: 'business',
    label: '商务与咨询',
    styles: [
      { id: 'editorial', label: '纸感立体海报', desc: '浅暖纸感底 + 瑞士网格' },
      { id: 'minimal3d', label: '极简留白立体', desc: '纯净浅灰留白 + 精致色块' },
      { id: 'corporate_glass', label: '商务磨砂透视', desc: '稳重深蓝底 + 透明玻璃层' },
      { id: 'monolith', label: '高端黑金石碑', desc: '深炭黑底 + 高对比亮金棱线' }
    ]
  },
  {
    id: 'creative',
    label: '创意与发布',
    styles: [
      { id: 'frosted', label: '极光磨砂玻璃', desc: '极光渐变底 + 通透磨砂框' },
      { id: 'one_skill', label: 'One Skill 暗黑玻璃', desc: '深曜石底 + 电光渐变 + 磨砂玻璃边框' },
      { id: 'duotone', label: '双色撞色波普', desc: '主辅色强撞 + 纯白高光' },
      { id: 'gradient_mesh', label: '弥散渐变流体', desc: '多点彩色弥散光斑' },
      { id: 'sunset_glow', label: '落日暖光剪影', desc: '暖调余晖渐变 + 柔光轮廓' }
    ]
  },
  {
    id: 'soft',
    label: '柔和与人文',
    styles: [
      { id: 'clay', label: '柔和 3D 黏土', desc: '柔光粉彩 + 奶油质感体块' },
      { id: 'pastel_paper', label: '莫兰迪拼贴纸艺', desc: '低饱和柔雅纸艺层次' },
      { id: 'nordic_mist', label: '北欧雾面极简', desc: '冷灰雾面质感 + 克制线条' },
      { id: 'warm_sand', label: '暖沙建筑光影', desc: '暖米沙色 + 柔和建筑投影' }
    ]
  }
];

const VISUAL_STYLE_OPTIONS = VISUAL_STYLE_GROUPS.flatMap((group) => group.styles);
const VISUAL_STYLE_PRESETS = [
  { label: '智能混搭（按主题自动匹配）', value: 'auto' },
  { label: '科技未来组合', value: 'combo:studio3d,neon,blueprint,metallic,cybergrid' },
  { label: '商务咨询组合', value: 'combo:editorial,minimal3d,corporate_glass,monolith' },
  { label: '创意发布组合', value: 'combo:frosted,duotone,gradient_mesh,sunset_glow' },
  { label: 'One Skill 暗黑玻璃组合', value: 'combo:one_skill,frosted,cybergrid' },
  { label: '柔和人文组合', value: 'combo:clay,pastel_paper,nordic_mist,warm_sand' }
];

function currentVisualStyle() {
  return localVisualStyleSelect?.value || 'auto';
}

function parseComboIds(value) {
  const raw = String(value || 'auto').trim();
  if (raw === 'auto') return [];
  if (raw.startsWith('combo:')) {
    return raw.slice(6).split(',').map((s) => s.trim()).filter(Boolean);
  }
  return VISUAL_STYLE_OPTIONS.some((item) => item.id === raw) ? [raw] : [];
}

function visualStyleSummary(value = currentVisualStyle()) {
  const raw = String(value || 'auto').trim();
  if (!raw || raw === 'auto') return '智能混搭（按主题自动组合）';
  const preset = VISUAL_STYLE_PRESETS.find((item) => item.value === raw);
  if (preset) return preset.label;
  const ids = parseComboIds(raw);
  if (ids.length === 1) {
    const found = VISUAL_STYLE_OPTIONS.find((item) => item.id === ids[0]);
    return found ? found.label : '智能混搭';
  }
  if (ids.length > 1) {
    const first = VISUAL_STYLE_OPTIONS.find((item) => item.id === ids[0]);
    return `${first ? first.label : ids[0]} 等 ${ids.length} 种组合`;
  }
  return '智能混搭';
}

function updateVisualStyleLabels() {
  const label = visualStyleSummary();
  const sidebarLabel = document.getElementById('sidebarVisualStyleLabel');
  if (sidebarLabel) sidebarLabel.textContent = label;
  const settingsLabel = document.getElementById('settingsVisualStyleLabel');
  if (settingsLabel) settingsLabel.textContent = `当前风格：${label}`;
  const editorBtn = document.getElementById('editorStylePickerBtn');
  if (editorBtn) editorBtn.textContent = `配图风格：${label}`;
  const modalSummary = document.getElementById('visualStyleModalSummary');
  if (modalSummary) modalSummary.textContent = `当前已选：${label}`;
}

function renderVisualStyleModal() {
  const current = currentVisualStyle();
  const selectedIds = new Set(parseComboIds(current));
  const presetsEl = document.getElementById('visualStylePresets');
  const groupsEl = document.getElementById('visualStyleGroups');
  if (presetsEl) {
    presetsEl.innerHTML = VISUAL_STYLE_PRESETS.map((preset) => `
      <button type="button" class="style-preset-btn ${current === preset.value ? 'active' : ''}" data-style-preset="${escapeHtml(preset.value)}">${escapeHtml(preset.label)}</button>
    `).join('');
  }
  if (groupsEl) {
    groupsEl.innerHTML = VISUAL_STYLE_GROUPS.map((group) => `
      <div class="style-group-block">
        <div class="style-group-title">${escapeHtml(group.label)}</div>
        <div class="style-cards-grid">
          ${group.styles.map((style) => `
            <button type="button" class="style-card-btn ${selectedIds.has(style.id) ? 'active' : ''}" data-style-card="${escapeHtml(style.id)}">
              <span class="style-card-name">${escapeHtml(style.label)}</span>
              <span class="style-card-desc">${escapeHtml(style.desc)}</span>
            </button>
          `).join('')}
        </div>
      </div>
    `).join('');
  }
  updateVisualStyleLabels();
}

function openVisualStylePicker() {
  renderVisualStyleModal();
  const modalEl = document.getElementById('visualStyleModal');
  if (modalEl && window.bootstrap?.Modal) {
    window.bootstrap.Modal.getOrCreateInstance(modalEl).show();
  }
}

function setVisualStyle(value, { persist = true, redraw = true } = {}) {
  const raw = String(value || 'auto').trim();
  const next = raw === 'auto' || raw.startsWith('combo:') || VISUAL_STYLE_OPTIONS.some((item) => item.id === raw)
    ? raw
    : 'auto';
  const changed = currentVisualStyle() !== next;
  if (localVisualStyleSelect) localVisualStyleSelect.value = next;
  renderVisualStyleModal();
  if (persist) {
    window.electronAPI.saveSettings({ localVisualStyle: next })
      .catch((err) => console.warn('保存配图风格失败:', err.message || err));
  }
  if (redraw && changed && !activeImageJob) {
    const localIndexes = Object.keys(generatedImages).map(Number)
      .filter((i) => generatedImageMeta[i] && generatedImageMeta[i].provider === 'local');
    if (localIndexes.length > 0) {
      statusText.textContent = `正在按「${visualStyleSummary(next)}」重绘本地配图...`;
      redrawLocalImagesForTheme(localIndexes)
        .then((result) => {
          if (result && result.done > 0) statusText.textContent = `已按新风格重绘 ${result.done} 张本地配图`;
        })
        .catch((err) => console.warn('切换风格重绘配图失败:', err.message || err));
    }
  }
}

document.getElementById('sidebarStylePickerBtn')?.addEventListener('click', openVisualStylePicker);
document.getElementById('openStylePickerFromSettings')?.addEventListener('click', openVisualStylePicker);
document.getElementById('visualStyleResetBtn')?.addEventListener('click', () => setVisualStyle('auto'));
document.getElementById('visualStylePresets')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-style-preset]');
  if (btn) setVisualStyle(btn.dataset.stylePreset);
});
document.getElementById('visualStyleGroups')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-style-card]');
  if (!btn) return;
  const id = btn.dataset.styleCard;
  const selected = new Set(parseComboIds(currentVisualStyle()));
  if (selected.has(id)) selected.delete(id);
  else selected.add(id);
  const nextList = Array.from(selected);
  if (nextList.length === 0) setVisualStyle('auto');
  else if (nextList.length === 1) setVisualStyle(nextList[0]);
  else setVisualStyle(`combo:${nextList.join(',')}`);
});
function currentLanguage() {
  const value = languageSelect?.value || 'auto';
  return value === 'zh' || value === 'en' ? value : 'auto';
}
const generatedImages = {};
// Per-page illustration metadata: { motif, provider: 'local'|'cloud', key }.
// `key` fingerprints the page copy + theme at generation time so the UI can
// flag "stale" art after edits or theme switches without extra hashing.
const generatedImageMeta = {};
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
    .catch((err) => console.warn('保存内容方向失败:', err.message || err));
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

async function loadSettings() {
  try {
    const settings = await window.electronAPI.getSettings();
    apiEndpointInput.value = settings.apiEndpoint || '';
    modelNameInput.value = settings.modelName || '';
    apiKeyInput.value = settings.apiKey || '';
    const initialTemp = settings.temperature ?? 0.7;
    temperatureInput.value = initialTemp;
    tempValue.textContent = initialTemp;
    maxTokensInput.value = settings.maxTokens || 4000;
    if (reasoningEffortSelect) {
      const storedEffort = settings.reasoningEffort;
      reasoningEffortSelect.value = REASONING_EFFORT_VALUES.includes(storedEffort) ? storedEffort : 'none';
    }
    outputPathSetting.value = settings.outputPath || './output';
    if (imageApiEndpointInput) imageApiEndpointInput.value = settings.imageApiEndpoint || '';
    if (imageApiKeyInput) imageApiKeyInput.value = settings.imageApiKey || '';
    if (imageModelInput) imageModelInput.value = settings.imageModel || '';
    customThemePrimary = settings.customThemePrimary || '';
    if (customThemeColor && customThemePrimary) customThemeColor.value = `#${customThemePrimary}`;
    if (directionSelect) {
      directionSelect.value = DIRECTION_HINTS[settings.contentDirection] ? settings.contentDirection : 'auto';
      updateDirectionHint();
    }
    if (languageSelect) {
      const storedLanguage = settings.outputLanguage;
      languageSelect.value = storedLanguage === 'en' ? 'en' : (storedLanguage && storedLanguage !== 'auto' ? 'zh' : 'auto');
    }
    savedTemplateId = typeof settings.templateId === 'string' ? settings.templateId : '';
    applyImageConfigMode(settings.imageConfigMode === 'independent' ? 'independent' : 'shared');
    applyImageProvider(settings.imageProvider === 'cloud' ? 'cloud' : 'local');
    if (localVisualStyleSelect) {
      localVisualStyleSelect.value = settings.localVisualStyle || 'auto';
    }
    if (aiDynamicSvgToggle) {
      aiDynamicSvgToggle.checked = Boolean(settings.aiDynamicSvg);
    }
    if (themeModeToggle) {
      themeModeToggle.checked = settings.themeMode === 'dark';
      updateThemeModeLabel();
    }
    updateVisualStyleLabels();
  } catch (err) {
    console.error('Failed to load settings:', err);
  }
}

selectOutputBtn?.addEventListener('click', async () => {
  const path = await window.electronAPI.selectOutputDir();
  if (path) outputPathSetting.value = path;
});

function setModelFetchStatus(message, isError) {
  if (!modelFetchStatus) return;
  modelFetchStatus.textContent = message || '';
  modelFetchStatus.classList.toggle('text-danger', Boolean(isError));
  modelFetchStatus.classList.toggle('text-success', !isError && Boolean(message));
}

function hideModelList() {
  if (!modelList) return;
  modelList.replaceChildren();
  modelList.classList.add('d-none');
}

function renderModelList(models) {
  if (!modelList) return;
  modelList.replaceChildren();
  models.forEach((id) => {
    const option = document.createElement('option');
    option.value = id;
    option.textContent = id;
    modelList.appendChild(option);
  });
  const current = modelNameInput.value.trim();
  if (current && models.includes(current)) modelList.value = current;
  modelList.classList.remove('d-none');
}

async function fetchAvailableModels() {
  const apiEndpoint = apiEndpointInput.value.trim();
  const apiKey = apiKeyInput.value.trim();
  if (!apiEndpoint) { setModelFetchStatus('请先填写 API Endpoint', true); return; }
  if (!apiKey) { setModelFetchStatus('请先填写 API Key', true); return; }

  hideModelList();
  setModelFetchStatus('正在获取模型列表...', false);
  setLoading(true, fetchModelsBtn);
  try {
    const result = await window.electronAPI.listModels({ apiEndpoint, apiKey });
    if (!result.success) throw new Error(result.error || '获取模型列表失败');
    const models = result.models || [];
    renderModelList(models);
    setModelFetchStatus(`已获取 ${models.length} 个模型，请在列表中选择`, false);
  } catch (err) {
    setModelFetchStatus(err.message || '获取模型列表失败', true);
  } finally {
    setLoading(false, fetchModelsBtn);
  }
}

fetchModelsBtn?.addEventListener('click', fetchAvailableModels);

modelList?.addEventListener('change', () => {
  if (!modelList.value) return;
  modelNameInput.value = modelList.value;
  setModelFetchStatus(`已选择模型：${modelList.value}`, false);
  updateSharedImagePreview();
});

saveSettingsBtn?.addEventListener('click', async () => {
  const settings = {
    apiEndpoint: apiEndpointInput.value,
    modelName: modelNameInput.value,
    apiKey: apiKeyInput.value,
    temperature: parseFloat(temperatureInput.value),
    maxTokens: parseInt(maxTokensInput.value),
    reasoningEffort: reasoningEffortSelect?.value || 'none',
    outputPath: outputPathSetting.value,
    contentDirection: directionSelect?.value || 'auto',
    outputLanguage: currentLanguage(),
    templateId: templateSelect?.value || '',
    imageConfigMode: currentImageConfigMode,
    imageProvider: currentImageProvider,
    aiDynamicSvg: Boolean(aiDynamicSvgToggle?.checked),
    themeMode: currentThemeMode(),
    localVisualStyle: localVisualStyleSelect?.value || 'auto',
    imageApiEndpoint: imageApiEndpointInput?.value || '',
    imageApiKey: imageApiKeyInput?.value || '',
    imageModel: imageModelInput?.value || ''
  };
  try {
    await window.electronAPI.saveSettings(settings);
    updateSharedImagePreview();
    saveSuccess.classList.remove('d-none');
    setTimeout(() => saveSuccess.classList.add('d-none'), 3000);
  } catch (err) {
    console.error('Failed to save settings:', err);
  }
});

function setPreviewValue(element, value, fallback = '未填写') {
  if (!element) return;
  element.textContent = value || fallback;
}

// Mirrors the first candidate produced by buildImageUrls() in ai-service.js so
// the settings preview shows the URL that will actually be requested.
function derivePreviewImageEndpoint(endpoint) {
  const raw = String(endpoint || '').trim();
  if (!raw) return '';
  let url;
  try {
    url = new URL(raw);
  } catch (err) {
    console.warn('Invalid endpoint for image URL preview:', err);
    return raw;
  }
  const path = url.pathname.replace(/\/+$/, '');
  if (/\/(?:images?\/generations?|image_generation|generations?)$/i.test(path)) return raw;
  const segments = path.split('/').filter(Boolean);
  const versionIndex = segments.findIndex((seg) => /^v\d+(?:\.\d+)?(?:beta\d*)?$/i.test(seg));
  if (versionIndex >= 0) {
    return `${url.origin}/${segments.slice(0, versionIndex + 1).join('/')}/images/generations`;
  }
  return `${url.origin}/v1/images/generations`;
}

function updateSharedImagePreview() {
  const endpoint = apiEndpointInput.value.trim();
  const key = apiKeyInput.value.trim();
  const model = modelNameInput.value.trim();
  setPreviewValue(sharedEndpointPreview, endpoint);
  setPreviewValue(sharedKeyPreview, key ? '已填写' : '未填写');
  setPreviewValue(sharedModelPreview, model);
  if (sharedImageUrlPreview) {
    sharedImageUrlPreview.textContent = derivePreviewImageEndpoint(endpoint) || '—';
  }
}

function applyImageConfigMode(mode) {
  const next = mode === 'independent' ? 'independent' : 'shared';
  currentImageConfigMode = next;
  if (imageModeToggle) {
    imageModeToggle.dataset.mode = next;
    imageModeToggle.querySelectorAll('[data-image-mode]').forEach((option) => {
      const isActive = option.dataset.imageMode === next;
      option.classList.toggle('active', isActive);
      option.setAttribute('aria-checked', String(isActive));
      option.tabIndex = isActive ? 0 : -1;
    });
  }
  imageSharedFields?.classList.toggle('d-none', next !== 'shared');
  imageIndependentFields?.classList.toggle('d-none', next !== 'independent');
  if (imageModeHint) imageModeHint.textContent = IMAGE_MODE_HINTS[next];
  if (imageModelHint) imageModelHint.textContent = IMAGE_MODEL_HINTS[next];
  if (next === 'shared') updateSharedImagePreview();
}

function applyImageProvider(provider) {
  const next = provider === 'cloud' ? 'cloud' : 'local';
  currentImageProvider = next;
  if (imageProviderToggle) {
    imageProviderToggle.dataset.provider = next;
    imageProviderToggle.querySelectorAll('[data-image-provider]').forEach((option) => {
      const isActive = option.dataset.imageProvider === next;
      option.classList.toggle('active', isActive);
      option.setAttribute('aria-checked', String(isActive));
      option.tabIndex = isActive ? 0 : -1;
    });
  }
  if (imageProviderHint) imageProviderHint.textContent = IMAGE_PROVIDER_HINTS[next];
  imageLocalInfo?.classList.toggle('d-none', next !== 'local');
  imageCloudConfig?.classList.toggle('d-none', next !== 'cloud');
}

function bindSegmentedToggle(toggle, attribute, onSelect) {
  if (!toggle) return;
  toggle.addEventListener('click', (e) => {
    const option = e.target.closest(`[data-${attribute}]`);
    if (option) onSelect(option.dataset[attribute === 'image-mode' ? 'imageMode' : 'imageProvider']);
  });
  toggle.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const options = Array.from(toggle.querySelectorAll(`[data-${attribute}]`));
    const activeIndex = options.findIndex((option) => option.classList.contains('active'));
    const next = options[(activeIndex + 1) % options.length];
    onSelect(next.dataset[attribute === 'image-mode' ? 'imageMode' : 'imageProvider']);
    next.focus();
  });
}

bindSegmentedToggle(imageModeToggle, 'image-mode', applyImageConfigMode);
bindSegmentedToggle(imageProviderToggle, 'image-provider', applyImageProvider);

[apiEndpointInput, apiKeyInput, modelNameInput].forEach((input) => {
  input?.addEventListener('input', () => {
    if (currentImageConfigMode === 'shared') updateSharedImagePreview();
  });
});

applyImageConfigMode('shared');
applyImageProvider('local');

function hexToRgb(hex) {
  const clean = String(hex || '').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  return {
    r: parseInt(full.slice(0, 2), 16) || 0,
    g: parseInt(full.slice(2, 4), 16) || 0,
    b: parseInt(full.slice(4, 6), 16) || 0
  };
}

function pickAccentInk(hex) {
  const { r, g, b } = hexToRgb(hex);
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return lum > 0.62 ? '#16202B' : '#FFFFFF';
}

function applyThemeAccent(theme) {
  const root = document.documentElement;
  const primary = theme.primary || '0288D1';
  const secondary = theme.secondary || '01579B';
  const { r, g, b } = hexToRgb(primary);
  root.style.setProperty('--accent', `#${primary}`);
  root.style.setProperty('--accent-strong', `#${secondary}`);
  root.style.setProperty('--accent-ink', pickAccentInk(primary));
  root.style.setProperty('--accent-soft', `rgba(${r}, ${g}, ${b}, 0.12)`);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showThemeHint(message, isError = false) {
  if (!themeRecommendHint) return;
  themeRecommendHint.textContent = message || '';
  themeRecommendHint.classList.toggle('d-none', !message);
  themeRecommendHint.classList.toggle('is-error', Boolean(isError));
}

function renderThemeOptions(list) {
  styleSelect.innerHTML = list
    .map((t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.name)}</option>`)
    .join('');
  styleSelect.value = themes[currentThemeId] ? currentThemeId : list[0].id;
  themeGrid.innerHTML = list.map((t) => `
    <button
      type="button"
      class="theme-item"
      data-theme="${escapeHtml(t.id)}"
      title="${escapeHtml(t.name)}"
      aria-label="${escapeHtml(t.name)}"
      aria-pressed="false"
    >
      <span class="theme-preview" style="background: linear-gradient(135deg, #${escapeHtml(t.primary)}, #${escapeHtml(t.secondary)})"></span>
    </button>
  `).join('');
}

async function loadThemes() {
  try {
    const remote = await window.electronAPI.getThemes();
    if (remote && remote.length > 0) {
      remote.forEach((t) => { themes[t.id] = t; });
    }
  } catch (err) {
    console.warn('Using local themes (get-themes failed):', err);
  }
  const list = Object.values(themes);
  renderThemeOptions(list);
  const initial = themes[currentThemeId] ? currentThemeId : list[0].id;
  selectTheme(initial);
  if (customThemeColor && customThemePrimary) customThemeColor.value = `#${customThemePrimary}`;
}

themeGrid.addEventListener('click', (e) => {
  const item = e.target.closest('.theme-item');
  if (item && themes[item.dataset.theme]) {
    selectTheme(item.dataset.theme, item);
  }
});

function selectTheme(themeId, element, options = {}) {
  const theme = themes[themeId];
  if (!theme) return;
  const previousThemeId = currentThemeId;
  const previousPrimary = themes[previousThemeId] ? themes[previousThemeId].primary : '';
  const target = element || themeGrid.querySelector(`.theme-item[data-theme="${themeId}"]`);
  document.querySelectorAll('.theme-item').forEach((el) => {
    const isActive = el === target;
    el.classList.toggle('active', isActive);
    el.setAttribute('aria-pressed', String(isActive));
  });
  currentThemeId = themeId;
  styleSelect.value = themeId;
  applyThemeAccent(theme);
  schedulePreviewRefresh(0);
  if (currentThemeName) currentThemeName.textContent = theme.name;
  const themePreview = document.getElementById('themePreview');
  if (themePreview) {
    themePreview.style.background = `linear-gradient(90deg, #${theme.primary}, #${theme.secondary})`;
  }
  if (themeId === 'custom' && customThemeColor && theme.primary) {
    customThemeColor.value = `#${theme.primary}`;
  }
  const paletteChanged = previousThemeId !== themeId
    || Boolean(previousPrimary && previousPrimary !== theme.primary);
  if (paletteChanged && options.redrawImages !== false) {
    handleThemeChangeImages();
  }
}

async function applyCustomTheme(payload = customThemeColor?.value || '') {
  if (!applyCustomThemeBtn) return;
  setLoading(true, applyCustomThemeBtn);
  try {
    const result = await window.electronAPI.applyCustomTheme(payload);
    if (!result?.success) throw new Error(result?.error || '应用品牌色失败');
    themes.custom = { ...result.theme, isCustom: true };
    customThemePrimary = result.theme.primary;
    renderThemeOptions(Object.values(themes));
    selectTheme('custom');
    const fontLabel = result.theme.font ? `，字体 ${result.theme.font}` : '';
    showThemeHint(`已应用品牌色 #${result.theme.primary}${fontLabel}，生成时将使用该主题`);
  } catch (err) {
    showThemeHint(err.message || '应用品牌色失败', true);
  } finally {
    setLoading(false, applyCustomThemeBtn);
  }
}

applyCustomThemeBtn?.addEventListener('click', () => applyCustomTheme());

function renderTemplateOptions(list) {
  if (!templateSelect) return;
  const options = ['<option value="">不套用模板（自定义）</option>'];
  list.forEach((template) => {
    options.push(`<option value="${escapeHtml(template.id)}">${escapeHtml(template.name)}</option>`);
  });
  templateSelect.innerHTML = options.join('');
}

async function loadTemplates() {
  if (!window.electronAPI?.getTemplates) return;
  try {
    const list = await window.electronAPI.getTemplates();
    if (Array.isArray(list)) {
      templates = list;
      renderTemplateOptions(list);
    }
  } catch (err) {
    console.warn('模板列表加载失败:', err.message || err);
  }
}

function applyTemplate(template, { persist = true } = {}) {
  if (!template) {
    if (templateDesc) templateDesc.textContent = DEFAULT_TEMPLATE_HINT;
    return;
  }
  if (themes[template.themeId]) selectTheme(template.themeId);
  if (directionSelect && DIRECTION_HINTS[template.direction]) {
    directionSelect.value = template.direction;
    updateDirectionHint();
  }
  const pages = Number(template.pages);
  if (pageRange && Number.isFinite(pages)) {
    pageRange.value = String(pages);
    if (pageCount) pageCount.textContent = pageRange.value;
  }
  if (templateDesc) templateDesc.textContent = template.description || DEFAULT_TEMPLATE_HINT;
  if (persist) {
    window.electronAPI.saveSettings({ contentDirection: template.direction, templateId: template.id })
      .catch((err) => console.warn('保存模板设置失败:', err.message || err));
  }
}

function applySavedTemplate() {
  if (!savedTemplateId || !templateSelect) return;
  const template = templates.find((item) => item.id === savedTemplateId);
  if (!template) return;
  templateSelect.value = template.id;
  applyTemplate(template, { persist: false });
}

templateSelect?.addEventListener('change', () => {
  const template = templates.find((item) => item.id === templateSelect.value);
  applyTemplate(template || null);
  if (!template) {
    window.electronAPI.saveSettings({ templateId: '' })
      .catch((err) => console.warn('保存模板设置失败:', err.message || err));
  }
});

async function extractThemeFromPptx() {
  if (!templatePptxBtn || !window.electronAPI?.extractPptxTheme) return;
  setLoading(true, templatePptxBtn);
  try {
    const result = await window.electronAPI.extractPptxTheme();
    if (result?.canceled) return;
    if (!result?.success) throw new Error(result?.error || '提取 .pptx 主题失败');
    const applied = await window.electronAPI.applyCustomTheme(result.palette);
    if (!applied?.success) throw new Error(applied?.error || '应用提取的主题失败');
    themes.custom = { ...applied.theme, isCustom: true };
    customThemePrimary = applied.theme.primary;
    renderThemeOptions(Object.values(themes));
    selectTheme('custom');
    showThemeHint(`已从 ${result.fileName} 提取主题色 #${applied.theme.primary} 并应用`, false);
  } catch (err) {
    showThemeHint(err.message || '提取 .pptx 主题失败', true);
  } finally {
    setLoading(false, templatePptxBtn);
  }
}

templatePptxBtn?.addEventListener('click', extractThemeFromPptx);

languageSelect?.addEventListener('change', () => {
  window.electronAPI.saveSettings({ outputLanguage: currentLanguage() })
    .catch((err) => console.warn('保存内容语言失败:', err.message || err));
  schedulePreviewRefresh(0);
});

async function requestThemeRecommendation({ silent = false } = {}) {
  const apiKey = apiKeyInput.value.trim();
  if (!apiKey) {
    if (!silent) showThemeHint('请先在「设置」中填写 API Key，再使用 AI 推荐主题', true);
    return;
  }
  const topic = topicInput.value.trim() || (currentContent && currentContent.title) || '';
  if (!topic && !currentContent) {
    if (!silent) showThemeHint('请先填写主题或生成大纲，再让 AI 推荐配色', true);
    return;
  }
  if (recommendThemeBtn) setLoading(true, recommendThemeBtn);
  showThemeHint('正在根据内容推荐配色主题...');
  try {
    const result = await window.electronAPI.recommendTheme({
      topic,
      content: currentContent,
      apiKey,
      apiEndpoint: apiEndpointInput.value.trim(),
      modelName: modelNameInput.value.trim()
    });
    if (!result?.success) throw new Error(result?.error || 'AI 推荐主题失败');
    if (!themes[result.themeId]) throw new Error('AI 返回了未知的配色主题');
    selectTheme(result.themeId);
    showThemeHint(`AI 推荐：${themes[result.themeId].name}${result.reason ? ` · ${result.reason}` : ''}`);
  } catch (err) {
    if (silent) console.warn('Theme recommendation skipped:', err);
    else showThemeHint(err.message || 'AI 推荐主题失败', true);
  } finally {
    if (recommendThemeBtn) setLoading(false, recommendThemeBtn);
  }
}

recommendThemeBtn?.addEventListener('click', () => requestThemeRecommendation({ silent: false }));

loadSettings();
Promise.all([loadThemes(), loadTemplates()])
  .then(() => {
    applySavedTemplate();
    return restoreDraftOnStart();
  })
  .catch((err) => console.warn('草稿恢复检查失败:', err));

if (window.electronAPI?.onProgress) {
  window.electronAPI.onProgress((data) => {
    if (data && typeof data.percent === 'number') {
      updateProgress(data.percent, data.text || '');
    }
  });
}

function clearGeneratedImages() {
  Object.keys(generatedImages).forEach((key) => delete generatedImages[key]);
  Object.keys(generatedImageMeta).forEach((key) => delete generatedImageMeta[key]);
}

async function generateContent() {
  const topic = topicInput.value.trim();
  const pages = parseInt(pageRange.value);
  const apiKey = apiKeyInput.value.trim();

  if (!topic) { showError('请输入 PPT 主题'); return; }
  if (!apiKey) { showError('请输入 API Key'); return; }

  hideError();
  setLoading(true, generateBtn);
  updateProgress(10, '正在生成内容...');

  try {
    const result = await window.electronAPI.generateContent({
      topic,
      pages,
      direction: directionSelect?.value || 'auto',
      language: currentLanguage(),
      reference: referenceDoc ? { fileName: referenceDoc.fileName, text: referenceDoc.text } : null,
      apiKey,
      apiEndpoint: apiEndpointInput.value.trim(),
      modelName: modelNameInput.value.trim()
    });
    if (result.success && result.content) {
      currentContent = result.content;
      clearGeneratedImages();
      pendingDraft = null;
      removeDraftBanner();
      updateProgress(100, '内容生成完成!');
      renderEditablePages();
      scheduleDraftSave(0);
      statusText.textContent = '内容已生成，可编辑后继续';
      requestThemeRecommendation({ silent: true }).catch((err) => console.warn('Theme recommendation error:', err));
    } else {
      showError(result.error || '内容生成失败');
    }
  } catch (err) {
    showError(err.message || '生成失败');
  } finally {
    setLoading(false, generateBtn);
  }
}

function imageContentKey(index, pageData) {
  const themeId = currentThemeId || styleSelect.value;
  const title = String((pageData && pageData.title) || '').trim();
  const summary = String((pageData && pageData.summary) || '').trim();
  const content = Array.isArray(pageData && pageData.content) ? pageData.content : [];
  return [themeId, customThemePrimary || '', title, summary, content.join('\n')].join('|');
}

function isImageStale(index) {
  const meta = generatedImageMeta[index];
  if (!generatedImages[index] || !meta || !meta.key) return false;
  const pageData = currentContent && currentContent.outline ? currentContent.outline[index] : null;
  return meta.key !== imageContentKey(index, pageData);
}

function neighborMotif(index) {
  const outline = currentContent && currentContent.outline ? currentContent.outline : [];
  for (let i = index - 1; i >= 0; i -= 1) {
    if (generatedImageMeta[i] && generatedImageMeta[i].motif) return generatedImageMeta[i].motif;
  }
  for (let i = index + 1; i < outline.length; i += 1) {
    if (generatedImageMeta[i] && generatedImageMeta[i].motif) return generatedImageMeta[i].motif;
  }
  return '';
}

function renderGeneratedImage(index, imageUrl, pageData) {
  const imgEl = document.getElementById(`img-page-${index}`);
  if (!imgEl) return;
  const img = document.createElement('img');
  img.src = imageUrl;
  img.className = 'page-image';
  const title = String((pageData && pageData.title) || '').trim();
  img.alt = title ? `${title} 配图` : '配图';
  imgEl.replaceChildren(img);
  imgEl.classList.remove('placeholder');
}

function collectImageSupport(model, outlineLength) {
  const support = {};
  for (let i = 0; i < outlineLength; i += 1) support[i] = false;
  const slides = (model && model.slides) || [];
  slides.forEach((slide) => {
    if (!Number.isInteger(slide.outlineIndex)) return;
    if (slide.kind === 'cover') support[slide.outlineIndex] = true;
    else if (slide.kind === 'content') support[slide.outlineIndex] = Boolean(slide.imageSupported);
  });
  return support;
}

async function loadImageSupportMap() {
  const outline = currentContent && currentContent.outline ? currentContent.outline : [];
  const result = await window.electronAPI.getPreviewModel({
    ...previewContext(),
    content: currentContent,
    imageIndexes: Object.keys(generatedImages).map(Number)
  });
  if (!result?.success || !result.model) return null;
  return collectImageSupport(result.model, outline.length);
}

function imagePlaceholderText(index, supported) {
  const outline = currentContent && currentContent.outline ? currentContent.outline : [];
  if (index === 1 && outline.length > 1) return '目录页自动排版，无需配图';
  if (!supported) return '本页为数据图表或章节版式，自动保留原排版，无需配图';
  return '点击「生成配图」或本页「重绘配图」绘制该页插画';
}

function updatePageImageUi(index) {
  if (!currentContent || !currentContent.outline || !currentContent.outline[index]) return;
  const supported = previewImageSupport[index] !== false;
  const hasImage = Boolean(generatedImages[index]);
  const staleTag = document.getElementById(`image-stale-${index}`);
  const regenBtn = previewArea.querySelector(`[data-regen-image="${index}"]`);
  if (regenBtn) {
    regenBtn.disabled = !supported;
    regenBtn.title = supported ? '只重新生成这一页的配图' : '数据图表与章节页自动保留原版式，无需配图';
  }
  if (staleTag) {
    const stale = hasImage && isImageStale(index);
    staleTag.classList.toggle('d-none', !stale);
    staleTag.textContent = stale ? '内容/配色已变，建议重绘' : '';
  }
  const container = document.getElementById(`img-page-${index}`);
  if (container && !hasImage) {
    const placeholder = container.querySelector('.placeholder-text');
    if (placeholder) placeholder.textContent = imagePlaceholderText(index, supported);
  }
}

function updateAllPageImageUi() {
  const outline = currentContent && currentContent.outline ? currentContent.outline : [];
  for (let i = 0; i < outline.length; i += 1) updatePageImageUi(i);
}

async function resolveImageSettings() {
  const saved = await window.electronAPI.getSettings();
  const mode = currentImageConfigMode === 'independent' ? 'independent' : 'shared';
  const provider = currentImageProvider === 'cloud' ? 'cloud' : 'local';
  const mainEndpoint = apiEndpointInput.value.trim() || saved.apiEndpoint || '';
  const mainKey = apiKeyInput.value.trim() || saved.apiKey || '';

  if (mode === 'shared') {
    return {
      provider,
      mode,
      imageApiEndpoint: mainEndpoint,
      imageModel: (imageModelInput?.value || '').trim(),
      apiKey: mainKey
    };
  }
  return {
    provider,
    mode,
    imageApiEndpoint: (imageApiEndpointInput?.value || '').trim() || saved.imageApiEndpoint || '',
    imageModel: (imageModelInput?.value || '').trim(),
    apiKey: (imageApiKeyInput?.value || '').trim() || mainKey
  };
}

function validateImageSettings(settings) {
  if (settings.mode === 'shared') {
    if (!settings.imageApiEndpoint) return '请先在「模型服务」中填写 API Endpoint';
    if (!settings.apiKey) return '请先在「模型服务」中填写 API Key';
    if (!settings.imageModel) return '请填写图像模型（需为支持生图的模型，如 gpt-image-1 / image-01）';
    return '';
  }
  if (!settings.imageApiEndpoint) return '请填写生图 API Endpoint';
  if (!settings.apiKey) return '请填写生图 API Key，或先填写模型服务 API Key';
  if (!settings.imageModel) return '请填写图像模型';
  return '';
}

async function generateLocalImageForPage(pageData, index, progress, previousMotif, variant = 0) {
  updateProgress(
    Math.round(((progress.position - 1) / progress.total) * 100),
    `本地绘制第 ${index + 1} 页配图（${progress.position}/${progress.total}）...`
  );
  try {
    const result = await window.electronAPI.renderVisual({
      page: pageData,
      index,
      previousMotif,
      variant,
      style: localVisualStyleSelect?.value || 'auto',
      topic: topicInput.value.trim(),
      direction: directionSelect?.value || 'auto',
      themeId: currentThemeId || styleSelect.value,
      customPrimary: themes.custom?.primary || customThemePrimary
    });
    if (result?.success && result.dataUrl) {
      generatedImages[index] = result.dataUrl;
      generatedImageMeta[index] = {
        motif: result.motif || '',
        provider: 'local',
        variant,
        key: imageContentKey(index, pageData)
      };
      renderGeneratedImage(index, result.dataUrl, pageData);
      return { failure: '', motif: result.motif || '' };
    }
    return { failure: `第 ${index + 1} 页：${result?.error || '未返回图片'}`, motif: '' };
  } catch (err) {
    return { failure: `第 ${index + 1} 页：${err.message || err}`, motif: '' };
  }
}

async function generateCloudImageForPage(pageData, index, progress, settings, theme, requestId) {
  const prompt = window.ImagePrompt.buildCloudImagePrompt(pageData, theme);
  updateProgress(
    Math.round(((progress.position - 1) / progress.total) * 100),
    `云端生成第 ${index + 1} 页图片（${progress.position}/${progress.total}）...`
  );
  try {
    const result = await window.electronAPI.generateImage({
      prompt,
      mode: settings.mode,
      imageEndpoint: settings.imageApiEndpoint,
      imageKey: settings.apiKey,
      imageModel: settings.imageModel,
      requestId: requestId || ''
    });
    if (result?.success && result.imageUrl) {
      generatedImages[index] = result.imageUrl;
      generatedImageMeta[index] = {
        motif: String(pageData.visual || ''),
        provider: 'cloud',
        key: imageContentKey(index, pageData)
      };
      renderGeneratedImage(index, result.imageUrl, pageData);
      return { failure: '', fatal: false, canceled: false };
    }
    return {
      failure: `第 ${index + 1} 页：${result?.error || '未返回图片'}`,
      fatal: Boolean(result?.fatal),
      canceled: Boolean(result?.canceled)
    };
  } catch (err) {
    return { failure: `第 ${index + 1} 页：${err.message || err}`, fatal: false, canceled: false };
  }
}

function reportImageFailures(failures, hasFatalFailure, totalPages) {
  const summary = hasFatalFailure
    ? '云端生图配置有误，已停止（详见提示）'
    : `配图生成失败 ${failures.length}/${totalPages} 页`;
  updateProgress(100, summary);
  showError(hasFatalFailure ? `配图失败：${failures[0]}` : `配图生成失败：${failures[0]}`);
  statusText.textContent = summary;
  console.warn('Image generation failures:', failures);
}

function isCloudImageReady(settings) {
  if (settings.provider !== 'cloud') return true;
  const invalidReason = validateImageSettings(settings);
  if (invalidReason) {
    showError(invalidReason);
    return false;
  }
  return true;
}

let activeImageJob = null;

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
    .catch((err) => console.warn('取消请求失败:', err.message || err));
}

async function collectImageTargets({ onlyMissing = false } = {}) {
  const support = await loadImageSupportMap();
  const outline = currentContent.outline;
  const map = support || {};
  const targets = [];
  let unsupported = 0;
  for (let i = 0; i < outline.length; i += 1) {
    if (i === 1 && outline.length > 1) continue;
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
  let done = 0;
  for (let position = 0; position < targets.length; position += 1) {
    if (job.canceled) break;
    const index = targets[position];
    const progress = { position: position + 1, total: targets.length };
    const outcome = await generateLocalImageForPage(outline[index], index, progress, previousMotif, runVariant);
    if (!outcome.failure) {
      done += 1;
      previousMotif = outcome.motif || previousMotif;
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
      ? await generateLocalImageForPage(pageData, index, progress, neighborMotif(index), variant)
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
        style: localVisualStyleSelect?.value || 'auto',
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
      console.warn(`重绘第 ${index + 1} 页本地配图失败:`, err.message || err);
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

function syncOutlineFromEditor() {
  if (!currentContent || !currentContent.outline) return;
  currentContent.outline.forEach((page, i) => {
    const titleEl = document.getElementById(`title-${i}`);
    const summaryEl = document.getElementById(`summary-${i}`);
    const contentEl = document.getElementById(`content-${i}`);
    const notesEl = document.getElementById(`notes-${i}`);
    if (titleEl) page.title = titleEl.value;
    if (summaryEl) page.summary = summaryEl.value.trim();
    if (contentEl) page.content = contentEl.value.split('\n').filter((c) => c.trim());
    if (notesEl) page.notes = notesEl.value.trim();
  });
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
      language: currentLanguage(),
      images: generatedImages,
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
      if (warnCount) console.warn('PPT generation warnings:', result.warnings);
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
  if (e.target.closest('#restoreDraftBtn')) restorePendingDraft();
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
  if (e.target.matches?.('input[id^="title-"], input[id^="summary-"], textarea[id^="content-"]')) {
    syncOutlineFromEditor();
    schedulePreviewRefresh();
    scheduleDraftSave();
    const match = e.target.id.match(/-(\d+)$/);
    if (match) updatePageImageUi(Number(match[1]));
  } else if (e.target.matches?.('textarea[id^="notes-"]')) {
    syncOutlineFromEditor();
    scheduleDraftSave();
  }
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

async function saveDraftNow() {
  if (!currentContent || !currentContent.outline) return;
  try {
    const result = await window.electronAPI.saveDraft({
      content: currentContent,
      images: { ...generatedImages },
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
      console.warn('草稿保存失败:', result.error);
    }
  } catch (err) {
    console.warn('草稿保存失败:', err.message || err);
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
      console.warn('检测到占位大纲草稿，已忽略并清理');
      await window.electronAPI.clearDraft();
      return;
    }
    pendingDraft = draft;
    renderDraftBanner(draft);
  } catch (err) {
    console.warn('读取草稿失败:', err.message || err);
  }
}

function restorePendingDraft() {
  if (!pendingDraft) return;
  const draft = pendingDraft;
  pendingDraft = null;
  currentContent = draft.content;
  applyOutlineImages(draft.images || {}, draft.imageMeta || {});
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
    applyCustomTheme(draft.customPrimary).catch((err) => console.warn('恢复自定义配色失败:', err));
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
    console.warn('清除草稿失败:', err.message || err);
  }
}

let previewModel = null;
let previewTimer = null;
let previewSeq = 0;

function previewContext() {
  return {
    themeId: currentThemeId || styleSelect.value,
    customPrimary: themes.custom?.primary || customThemePrimary,
    themeMode: currentThemeMode(),
    topic: topicInput.value.trim(),
    language: currentLanguage()
  };
}

themeModeToggle?.addEventListener('change', () => {
  updateThemeModeLabel();
  window.electronAPI?.saveSettings?.({ themeMode: currentThemeMode() }).catch(() => {});
  schedulePreviewRefresh(0);
});

function paintPreviewHosts() {
  if (!previewModel || !window.SlidePreview) return;
  previewArea.querySelectorAll('.slide-preview-host').forEach((host) => {
    const index = Number(host.dataset.outlineIndex);
    const descriptor = previewModel.slides.find((slide) => slide.outlineIndex === index);
    window.SlidePreview.renderInto(host, descriptor, previewModel, generatedImages);
  });
}

async function refreshSlidePreview() {
  if (!currentContent || !currentContent.outline) return;
  if (!window.electronAPI?.getPreviewModel || !window.SlidePreview) return;
  syncOutlineFromEditor();
  const seq = ++previewSeq;
  const result = await window.electronAPI.getPreviewModel({
    ...previewContext(),
    content: currentContent,
    imageIndexes: Object.keys(generatedImages).map(Number)
  });
  if (seq !== previewSeq) return;
  if (!result?.success || !result.model) {
    console.warn('Preview model unavailable:', result?.error || '未知原因');
    return;
  }
  previewModel = result.model;
  const outlineLength = currentContent && currentContent.outline ? currentContent.outline.length : 0;
  previewImageSupport = collectImageSupport(previewModel, outlineLength);
  paintPreviewHosts();
  updateAllPageImageUi();
}

function schedulePreviewRefresh(delay = 140) {
  if (!currentContent || !window.electronAPI?.getPreviewModel) return;
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => {
    refreshSlidePreview().catch((err) => console.warn('Slide preview refresh failed:', err));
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
    if (remaining) console.warn('Outline QA warnings after repair:', result.warnings);
  } catch (err) {
    showError(err.message || 'AI 修复失败');
  } finally {
    setLoading(false, repairBtn);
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
          <button id="editorStylePickerBtn" class="btn btn-outline-primary btn-sm" type="button" title="点击弹出并自由组合 17 种 3D 配图风格">配图风格：${escapeHtml(visualStyleSummary())}</button>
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
        <button id="cancelImgBtn" class="btn btn-outline-danger btn-sm d-none" type="button" title="停止继续生成剩余的配图">取消配图</button>
        <span id="draftHint" class="draft-hint" role="status"></span>
      </div>
      <div class="pages-editor">
        ${outline.map((page, i) => {
          const image = generatedImages[i];
          const isTocPage = i === 1 && outline.length > 1;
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

const manualBtn = document.getElementById('manualBtn');

function createManualContent(topic, pages) {
  return {
    title: topic,
    outline: Array.from({ length: pages }, (_, i) => {
      if (i === 0) {
        return { page: 1, title: '封面', summary: topic, content: [], notes: '', visual: 'horizon' };
      }
      if (i === 1) {
        return { page: 2, title: '目录', summary: '', content: [], notes: '', visual: 'compass' };
      }
      if (pages >= 3 && i === pages - 1) {
        return {
          page: i + 1,
          title: 'Thanks',
          summary: '感谢聆听，欢迎交流与提问',
          content: [],
          notes: '感谢各位聆听，欢迎交流与提问。',
          visual: 'horizon'
        };
      }
      return {
        page: i + 1,
        title: `第 ${i - 1} 部分`,
        summary: '',
        content: ['要点 1', '要点 2', '要点 3'],
        notes: '',
        visual: ''
      };
    })
  };
}

manualBtn?.addEventListener('click', () => {
  const topic = topicInput.value.trim();
  if (!topic) { showError('请输入 PPT 主题'); return; }
  hideError();
  const pages = parseInt(pageRange.value);
  currentContent = createManualContent(topic, pages);
  clearGeneratedImages();
  pendingDraft = null;
  removeDraftBanner();
  updateProgress(100, '已生成基础大纲，可直接编辑');
  renderEditablePages();
  scheduleDraftSave(0);
  statusText.textContent = '基础大纲已生成（未调用 AI），可编辑后继续';
});

document.addEventListener('click', (e) => {
  const link = e.target.closest('[data-external-url]');
  if (!link) return;
  const url = link.dataset.externalUrl;
  window.electronAPI.openExternal(url).then((result) => {
    if (result && result.success === false) console.warn('打开外部链接失败:', result.error);
  }).catch((err) => console.warn('打开外部链接失败:', err.message || err));
});

document.getElementById('openFolderBtn')?.addEventListener('click', () => {
  const path = outputPath.textContent;
  if (path) window.electronAPI.openFolder(path);
});
