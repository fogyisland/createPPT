/* The model service and the theme catalogue: loading the settings,
fetching the model list, the image engine switches and the theme picker. */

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
    if (densitySelect) {
      densitySelect.value = settings.contentDensity === 'concise' || settings.contentDensity === 'text-heavy'
        ? settings.contentDensity
        : 'standard';
    }
    if (transitionSelect) {
      transitionSelect.value = settings.slideTransition || 'morph';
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
    if (diagramStyleToggle) {
      diagramStyleToggle.checked = settings.diagramStyle === 'sketch';
      updateDiagramStyleLabel();
    }
    updateVisualStyleLabels();
  } catch (err) {
    logError('Failed to load settings:', err);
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
    const result = await window.electronAPI.saveSettings(settings);
    updateSharedImagePreview();
    if (result && Array.isArray(result.rejected) && result.rejected.length) {
      // The main process drops values that are out of range; saying "saved"
      // would hide that the field the user just edited was ignored.
      showError(`以下设置超出允许范围，已忽略：${result.rejected.join('、')}`);
      return;
    }
    hideError();
    saveSuccess.classList.remove('d-none');
    setTimeout(() => saveSuccess.classList.add('d-none'), 3000);
  } catch (err) {
    logError('Failed to save settings:', err);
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
    logWarn('Invalid endpoint for image URL preview:', err);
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
    logWarn('Using local themes (get-themes failed):', err);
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
    logWarn('模板列表加载失败:', err.message || err);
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
      .catch((err) => logWarn('保存模板设置失败:', err.message || err));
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
      .catch((err) => logWarn('保存模板设置失败:', err.message || err));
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
    .catch((err) => logWarn('保存内容语言失败:', err.message || err));
  schedulePreviewRefresh(0);
});

densitySelect?.addEventListener('change', () => {
  window.electronAPI.saveSettings({ contentDensity: currentDensity() })
    .catch((err) => logWarn('保存内容密度失败:', err.message || err));
});

transitionSelect?.addEventListener('change', () => {
  window.electronAPI.saveSettings({ slideTransition: currentTransition() })
    .catch((err) => logWarn('保存页面切换失败:', err.message || err));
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
    // The theme map is a plain object, so "constructor" would resolve to
    // Object.prototype.constructor and pass this check.
    if (!Object.hasOwn(themes, result.themeId)) throw new Error('AI 返回了未知的配色主题');
    selectTheme(result.themeId);
    showThemeHint(`AI 推荐：${themes[result.themeId].name}${result.reason ? ` · ${result.reason}` : ''}`);
  } catch (err) {
    if (silent) logWarn('Theme recommendation skipped:', err);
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
  .catch((err) => logWarn('草稿恢复检查失败:', err));

if (window.electronAPI?.onProgress) {
  window.electronAPI.onProgress((data) => {
    if (data && typeof data.percent === 'number') {
      updateProgress(data.percent, data.text || '');
    }
  });
}
