const { log } = require('./log');
const fs = require('fs');
const path = require('path');
const { app, ipcMain, dialog, shell, nativeImage } = require('electron');
const {
  listThemes, isValidHexColor, normalizeHexColor, createCustomTheme, sanitizePaletteOptions,
  summarizeTheme, resolveTheme
} = require('./themes');
const { listTemplates, extractThemeFromPptx } = require('./templates');
const { settings } = require('./settings-store');
const {
  generateContent, recommendTheme, repairContent, revisePage, generateImage, generateDynamicSvg, listModels, resolveImageConfig, critiqueOutline, critiqueVisuals
} = require('./ai-service');
const { buildPPT } = require('./ppt-builder');
const { renderVisual, renderCustomSvg } = require('./visual-renderer');
const { resolveDeckStyles } = require('./visual-art');
const { localizeImage } = require('./image-localizer');
const { buildPreviewModel } = require('./slide-preview');
const { extractDocumentText } = require('./document-text');
const { buildExportPayload, exportDeck } = require('./export-service');
const { preloadMermaidDiagrams } = require('./mermaid-adapter');
const { preloadInfographics } = require('./infographic-adapter');
const { normalizeOutlinePlan } = require('./outline-schema');
const outlineIo = require('./outline-io');
const { createDraftStore } = require('./draft-store');

const activeRequests = new Map();
let draftStore = null;

// Every IPC payload is renderer-controlled, so it is normalised to a plain
// object before any property is read from it: `null` and arrays must not
// reach a destructuring statement or a property lookup.
function toPlainObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

// The outline schema caps a deck at 40 pages, so a request for more pages
// would only waste tokens: the model would be asked for a deck the parser
// truncates anyway.
const MIN_PAGES = 1;
const MAX_PAGES = 40;

function clampPages(value) {
  const pages = Number(value);
  if (!Number.isFinite(pages)) return 10;
  return Math.min(Math.max(Math.round(pages), MIN_PAGES), MAX_PAGES);
}

function getDraftStore() {
  if (!draftStore) {
    draftStore = createDraftStore({ filePath: path.join(app.getPath('userData'), 'draft.json') });
  }
  return draftStore;
}

function normalizeImportedOutline(parsed, fallbackTitle) {
  const normalized = normalizeOutlinePlan(
    { title: parsed.title || fallbackTitle, outline: parsed.outline },
    { topic: fallbackTitle }
  );
  if (!normalized.content || normalized.content.outline.length === 0) {
    throw new Error(normalized.repairs[0] || '大纲内容为空');
  }
  return normalized.content;
}

function sanitizeFileName(name, fallback = '演示文稿') {
  const cleaned = String(name || '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\\/:*?"<>|\u0000-\u001F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return cleaned || fallback;
}

function resolveSaveDefaultPath(fileName) {
  const configured = String(settings.get('outputPath') || '').trim();
  if (!configured || configured === './output') return fileName;
  const resolved = path.resolve(configured);
  try {
    if (fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()) {
      return path.join(resolved, fileName);
    }
  } catch {
    // Fall back to bare filename if configured directory is inaccessible.
  }
  return fileName;
}

function sanitizeReference(reference) {
  if (!reference || typeof reference !== 'object') return null;
  const text = String(reference.text || '').trim();
  if (!text) return null;
  const fileName = String(reference.fileName || '参考资料').trim().slice(0, 120) || '参考资料';
  return { fileName, text };
}

function readCustomPalette() {
  const stored = settings.get('customThemePalette');
  return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
}

// Options accepted by resolveTheme()/createCustomTheme(): the brand color plus
// any palette or font overrides extracted from a .pptx.
function customThemeOptions(overrides = null) {
  const source = overrides && typeof overrides === 'object' ? overrides : {};
  const primary = source.primary || settings.get('customThemePrimary');
  return { ...readCustomPalette(), ...source, ...(primary ? { primary } : {}) };
}

function themesWithCustom() {
  const themes = listThemes();
  const customPrimary = settings.get('customThemePrimary');
  if (isValidHexColor(customPrimary)) {
    themes.push(summarizeTheme(createCustomTheme(customPrimary, '品牌定制', readCustomPalette())));
  }
  return themes;
}

function register(getMainWindow) {
  ipcMain.handle('get-themes', () => themesWithCustom());

  ipcMain.handle('get-templates', () => listTemplates());

  // Reads ppt/theme/theme1.xml from a user-picked .pptx and returns palette
  // overrides; the renderer then calls apply-custom-theme to persist them.
  ipcMain.handle('extract-pptx-theme', async () => {
    try {
      const { canceled, filePaths } = await dialog.showOpenDialog(getMainWindow(), {
        title: '选择 .pptx 文件以提取主题色与字体',
        properties: ['openFile'],
        filters: [{ name: 'PowerPoint 演示文稿', extensions: ['pptx'] }]
      });
      if (canceled || !filePaths || !filePaths[0]) return { success: false, canceled: true };
      const palette = extractThemeFromPptx(filePaths[0]);
      return { success: true, palette, fileName: path.basename(filePaths[0]) };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('apply-custom-theme', async (event, payload) => {
    try {
      const source = typeof payload === 'string' ? { primary: payload } : (payload || {});
      const primary = source.primary || source.color;
      const palette = sanitizePaletteOptions(source);
      const theme = createCustomTheme(primary, '品牌定制', palette);
      settings.set('customThemePrimary', normalizeHexColor(primary));
      settings.set('customThemePalette', palette);
      return { success: true, theme: summarizeTheme(theme), palette };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('recommend-theme', async (event, payload) => {
    const params = toPlainObject(payload);
    try {
      const key = params.apiKey || settings.get('apiKey');
      const endpoint = params.apiEndpoint || settings.get('apiEndpoint');
      const model = params.modelName || settings.get('modelName');
      const result = await recommendTheme({
        topic: params.topic,
        content: params.content,
        apiKey: key,
        apiEndpoint: endpoint,
        modelName: model,
        reasoningEffort: params.reasoningEffort || settings.get('reasoningEffort')
      });
      return { success: true, ...result };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  // QA-driven repair: pages flagged by auditOutline are rewritten by the model
  // and merged back into the plan; the renderer patches only those pages.
  ipcMain.handle('repair-content', async (event, payload) => {
    const params = toPlainObject(payload);
    try {
      const result = await repairContent({
        topic: params.topic,
        direction: params.direction || settings.get('contentDirection'),
        language: params.language || settings.get('outputLanguage'),
        content: params.content,
        apiKey: params.apiKey || settings.get('apiKey'),
        apiEndpoint: params.apiEndpoint || settings.get('apiEndpoint'),
        modelName: params.modelName || settings.get('modelName'),
        temperature: settings.get('temperature'),
        maxTokens: settings.get('maxTokens'),
        reasoningEffort: params.reasoningEffort || settings.get('reasoningEffort'),
        density: settings.get('contentDensity')
      });
      return { success: true, ...result };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  // Deck-level narrative critique: what is the deck arguing, and do the pages
  // support it? The pages it names can be repaired by the existing loop.
  ipcMain.handle('critique-outline', async (event, params = {}) => {
    try {
      const result = await critiqueOutline({
        topic: params.topic,
        content: params.content,
        apiKey: params.apiKey || settings.get('apiKey'),
        apiEndpoint: params.apiEndpoint || settings.get('apiEndpoint'),
        modelName: params.modelName || settings.get('modelName'),
        reasoningEffort: params.reasoningEffort || settings.get('reasoningEffort')
      });
      return { success: true, ...result };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  // Visual critique: the slides are rendered by the export machinery and shown
  // to a model that can see them. The chat endpoint has to support vision.
  ipcMain.handle('critique-visuals', async (event, params = {}) => {
    try {
      const result = await critiqueVisuals({
        topic: params.topic,
        content: params.content,
        apiKey: params.apiKey || settings.get('apiKey'),
        apiEndpoint: params.apiEndpoint || settings.get('apiEndpoint'),
        modelName: params.modelName || settings.get('modelName'),
        reasoningEffort: params.reasoningEffort || settings.get('reasoningEffort'),
        themeId: params.themeId,
        customPrimary: params.customPrimary,
        customTheme: params.customTheme,
        themeMode: params.themeMode,
        diagramStyle: params.diagramStyle,
        onProgress: (done, total) => event.sender.send('ppt-progress', {
          percent: Math.round((done / Math.max(total, 1)) * 90),
          text: `正在渲染第 ${done}/${total} 页用于视觉检查...`
        })
      });
      return { success: true, ...result };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  // Single-page AI revision: the renderer sends the page JSON plus the user's
  // free-form instruction and gets only that page back, normalised.
  ipcMain.handle('revise-page', async (event, payload) => {
    const params = toPlainObject(payload);
    try {
      const result = await revisePage({
        topic: params.topic,
        direction: params.direction || settings.get('contentDirection'),
        language: params.language || settings.get('outputLanguage'),
        page: params.page,
        pageNum: params.pageNum,
        instruction: params.instruction,
        apiKey: params.apiKey || settings.get('apiKey'),
        apiEndpoint: params.apiEndpoint || settings.get('apiEndpoint'),
        modelName: params.modelName || settings.get('modelName'),
        temperature: settings.get('temperature'),
        maxTokens: settings.get('maxTokens'),
        reasoningEffort: params.reasoningEffort || settings.get('reasoningEffort'),
        density: settings.get('contentDensity')
      });
      return { success: true, ...result };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  // Live 16:9 preview: the renderer never re-implements layout selection; it
  // asks for the same descriptors the PPTX builder would derive.
  ipcMain.handle('preview-model', async (event, payload) => {
    const params = toPlainObject(payload);
    try {
      const themeMode = params.themeMode || settings.get('themeMode') || 'light';
      const diagramStyle = params.diagramStyle || settings.get('diagramStyle') || 'clean';
      const theme = resolveTheme(
        params.themeId,
        params.customPrimary || settings.get('customThemePrimary'),
        customThemeOptions(params.customTheme),
        themeMode
      );
      await preloadMermaidDiagrams(params.content);
      await preloadInfographics(params.content, theme, diagramStyle);
      const model = buildPreviewModel({
        content: params.content,
        themeId: params.themeId,
        customPrimary: params.customPrimary || settings.get('customThemePrimary'),
        customTheme: customThemeOptions(params.customTheme),
        themeMode,
        diagramStyle,
        topic: params.topic,
        imageIndexes: params.imageIndexes,
        language: params.language || settings.get('outputLanguage')
      });
      return { success: true, model };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('render-visual', async (event, payload) => {
    const params = toPlainObject(payload);
    try {
      const theme = resolveTheme(
        params.themeId || 'corporate',
        params.customPrimary || settings.get('customThemePrimary'),
        customThemeOptions(params.customTheme),
        params.themeMode || settings.get('themeMode') || 'light'
      );
      const useAiSvg = Boolean(params.aiDynamicSvg ?? settings.get('aiDynamicSvg'));
      const apiKey = settings.get('apiKey');
      const apiEndpoint = settings.get('apiEndpoint');
      const modelName = settings.get('modelName');
      if (useAiSvg && apiKey && apiEndpoint && modelName) {
        try {
          const svg = await generateDynamicSvg({
            apiEndpoint,
            apiKey,
            modelName,
            topic: params.topic || '',
            page: params.page,
            theme,
            style: params.style || settings.get('localVisualStyle'),
            reasoningEffort: settings.get('reasoningEffort')
          });
          if (svg) {
            const customVisual = await renderCustomSvg({ svg, backgroundColor: theme.bg || '#0B1220' });
            return { success: true, ...customVisual };
          }
        } catch (svgErr) {
          log.warn(`AI 动态 SVG 生成失败，已自动回退本地 3D 引擎: ${svgErr.message || svgErr}`);
        }
      }
      const visual = await renderVisual({
        theme,
        page: params.page,
        index: params.index || 0,
        motif: params.motif,
        previousMotif: params.previousMotif,
        previousStyle: params.previousStyle,
        style: params.style || settings.get('localVisualStyle'),
        topic: params.topic || '',
        direction: params.direction || settings.get('contentDirection'),
        variant: Number(params.variant) || 0,
        role: params.role || 'content'
      });
      return { success: true, ...visual };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  // Deck-level rendering family: one coherent visual language per deck, with
  // a primary + accent style so neighbouring pages still differ.
  ipcMain.handle('resolve-deck-styles', async (event, payload) => {
    const params = toPlainObject(payload);
    try {
      const theme = resolveTheme(
        params.themeId || 'corporate',
        params.customPrimary || settings.get('customThemePrimary'),
        customThemeOptions(params.customTheme),
        params.themeMode || settings.get('themeMode') || 'light'
      );
      return {
        success: true,
        ...resolveDeckStyles({
          style: params.style || settings.get('localVisualStyle'),
          topic: params.topic || '',
          direction: params.direction || settings.get('contentDirection'),
          theme,
          seed: params.seed || 'deck'
        })
      };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('open-external', async (event, url) => {
    try {
      const target = new URL(String(url || ''));
      if (target.protocol !== 'https:' && target.protocol !== 'http:') {
        return { success: false, error: '仅支持打开 http/https 链接' };
      }
      await shell.openExternal(target.toString());
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  // The path comes from the renderer, so it is validated before the shell is
  // asked to reveal it: a missing or non-directory path would throw inside
  // Electron, and an arbitrary path would point the user at the file system.
  ipcMain.handle('open-folder', async (event, filePath) => {
    const target = String(filePath || '').trim();
    if (!target) return { success: false, error: '未提供目录路径' };
    try {
      const resolved = path.resolve(target);
      const stat = fs.statSync(resolved);
      if (!stat.isDirectory()) return { success: false, error: '该路径不是文件夹' };
      shell.showItemInFolder(resolved);
      return { success: true, path: resolved };
    } catch (err) {
      return { success: false, error: `无法打开文件夹：${err.message || err}` };
    }
  });

  ipcMain.handle('get-settings', () => settings.getAll());

  ipcMain.handle('save-settings', (event, newSettings) => {
    try {
      // Rejected keys are reported back so the UI can tell the user which
      // value was out of range instead of silently claiming "saved".
      return settings.setMany(toPlainObject(newSettings));
    } catch (err) {
      return { success: false, error: err.message, saved: 0, rejected: [] };
    }
  });

  ipcMain.handle('select-output-dir', async () => {
    const mainWindow = getMainWindow();
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory']
    });
    if (result.filePaths[0]) {
      settings.set('outputPath', result.filePaths[0]);
      return result.filePaths[0];
    }
    return null;
  });

  ipcMain.handle('generate-content', async (event, payload) => {
    try {
      const { topic, pages, apiKey, apiEndpoint, modelName, direction, reference, language } = toPlainObject(payload);
      const endpoint = apiEndpoint || settings.get('apiEndpoint');
      const model = modelName || settings.get('modelName');
      const temperature = settings.get('temperature');
      const maxTokens = settings.get('maxTokens');
      const chosenDirection = direction || settings.get('contentDirection');
      const chosenLanguage = language || settings.get('outputLanguage');
      const content = await generateContent(
        topic, clampPages(pages), apiKey, endpoint, model, temperature, maxTokens, chosenDirection,
        sanitizeReference(reference), chosenLanguage, settings.get('reasoningEffort'),
        settings.get('contentDensity')
      );
      return { success: true, content };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('pick-reference-file', async () => {
    try {
      const mainWindow = getMainWindow();
      const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
        title: '选择参考资料',
        properties: ['openFile'],
        filters: [
          { name: '支持的文件（Word / PDF / PPT / Markdown）', extensions: ['docx', 'docm', 'pdf', 'pptx', 'pptm', 'doc', 'ppt', 'md', 'markdown'] },
          { name: '所有文件', extensions: ['*'] }
        ]
      });
      if (canceled || !filePaths || filePaths.length === 0) return { success: false, canceled: true };
      const parsed = extractDocumentText(filePaths[0]);
      return { success: true, ...parsed };
    } catch (err) {
      return { success: false, error: err.message || '文件解析失败' };
    }
  });

  ipcMain.handle('list-models', async (event, payload) => {
    try {
      const { apiEndpoint, apiKey } = toPlainObject(payload);
      const endpoint = apiEndpoint || settings.get('apiEndpoint');
      const key = apiKey || settings.get('apiKey');
      const models = await listModels(endpoint, key);
      return { success: true, models };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  // Several cloud image requests may share one request id (concurrent batch),
  // so each id maps to every in-flight controller that must be aborted on cancel.
  function trackRequest(requestId, controller) {
    if (!requestId) return;
    if (!activeRequests.has(requestId)) activeRequests.set(requestId, new Set());
    activeRequests.get(requestId).add(controller);
  }

  function untrackRequest(requestId, controller) {
    if (!requestId) return;
    const group = activeRequests.get(requestId);
    if (!group) return;
    group.delete(controller);
    if (group.size === 0) activeRequests.delete(requestId);
  }

  ipcMain.handle('generate-image', async (event, payload) => {
    const params = toPlainObject(payload);
    const requestId = String(params.requestId || '');
    const controller = new AbortController();
    trackRequest(requestId, controller);
    try {
      const config = resolveImageConfig(params, settings.getAll());
      const result = await generateImage(params.prompt, config.endpoint, config.model, config.key, controller.signal);
      if (!result || !result.success || !result.imageUrl) return result;
      const localized = await localizeImage(result.imageUrl, { signal: controller.signal, nativeImage });
      if (!localized.localized) return result;
      return { ...result, imageUrl: localized.imageUrl, sourceUrl: localized.sourceUrl };
    } catch (err) {
      return { success: false, error: err.message };
    } finally {
      untrackRequest(requestId, controller);
    }
  });

  ipcMain.handle('cancel-request', (event, requestId) => {
    const group = activeRequests.get(String(requestId || ''));
    if (!group || group.size === 0) return { success: false, error: '没有可取消的进行中请求' };
    group.forEach((controller) => controller.abort());
    return { success: true };
  });

  ipcMain.handle('save-draft', (event, draft) => {
    try {
      return { success: true, ...getDraftStore().save(draft) };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('load-draft', () => {
    try {
      return { success: true, draft: getDraftStore().load() };
    } catch (err) {
      return { success: false, error: err.message, draft: null };
    }
  });

  ipcMain.handle('clear-draft', () => ({ success: getDraftStore().clear() }));

  // Diagnostics from the renderer. A packaged Windows build is started from
  // Explorer, so there is no console and no developer tools: without this
  // channel every renderer-side warning would be lost.
  ipcMain.handle('report-log', (event, level, message) => {
    const text = String(message ?? '').slice(0, 2000);
    if (!text) return { success: false };
    if (level === 'error') log.error('[渲染进程]', text);
    else log.warn('[渲染进程]', text);
    return { success: true };
  });

  // Illustrations are stored as individual files so the draft document stays
  // small; the renderer keeps the picture in memory and the draft only holds
  // the file name to read it back from.
  ipcMain.handle('save-draft-image', (event, dataUrl) => {
    try {
      return { success: true, name: getDraftStore().saveImage(String(dataUrl || '')) };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('read-draft-image', (event, name) => {
    try {
      return { success: true, dataUrl: getDraftStore().readImage(String(name || '')) };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('export-outline', async (event, payload) => {
    const params = toPlainObject(payload);
    try {
      const format = params.format === 'md' ? 'md' : 'json';
      const content = params.content || {};
      const baseName = sanitizeFileName(content.title || '演示大纲', '演示大纲');
      const extension = format === 'md' ? '.md' : '.json';
      const { canceled, filePath } = await dialog.showSaveDialog(getMainWindow(), {
        defaultPath: resolveSaveDefaultPath(`${baseName}${extension}`),
        filters: format === 'md'
          ? [{ name: 'Markdown 大纲', extensions: ['md'] }]
          : [{ name: 'JSON 大纲', extensions: ['json'] }]
      });
      if (canceled || !filePath) return { success: false, canceled: true };
      const target = filePath.toLowerCase().endsWith(extension) ? filePath : `${filePath}${extension}`;
      outlineIo.writeOutlineFile(target, format, content);
      return { success: true, output: target };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('import-outline', async () => {
    try {
      const { canceled, filePaths } = await dialog.showOpenDialog(getMainWindow(), {
        title: '导入大纲',
        properties: ['openFile'],
        filters: [{ name: '大纲文件（JSON / Markdown）', extensions: ['json', 'md', 'markdown'] }]
      });
      if (canceled || !filePaths || !filePaths[0]) return { success: false, canceled: true };
      const filePath = filePaths[0];
      const text = fs.readFileSync(filePath, 'utf8');
      const parsed = outlineIo.parseOutlineFile(filePath, text);
      const fallbackTitle = path.basename(filePath, path.extname(filePath));
      const content = normalizeImportedOutline(parsed, fallbackTitle);
      return { success: true, content, fileName: path.basename(filePath) };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  // Export the exact 16:9 preview deck as PDF or one PNG per slide.
  ipcMain.handle('export-deck', async (event, payload) => {
    const params = toPlainObject(payload);
    try {
      const themeMode = params.themeMode || settings.get('themeMode') || 'light';
      const diagramStyle = params.diagramStyle || settings.get('diagramStyle') || 'clean';
      const theme = resolveTheme(
        params.themeId,
        params.customPrimary || settings.get('customThemePrimary'),
        customThemeOptions(params.customTheme),
        themeMode
      );
      await preloadMermaidDiagrams(params.content);
      await preloadInfographics(params.content, theme, diagramStyle);
      const format = params.format === 'png' ? 'png' : 'pdf';
      const payload = buildExportPayload({
        content: params.content,
        themeId: params.themeId,
        customPrimary: params.customPrimary || settings.get('customThemePrimary'),
        customTheme: customThemeOptions(params.customTheme),
        themeMode: params.themeMode || settings.get('themeMode') || 'light',
        diagramStyle: params.diagramStyle || settings.get('diagramStyle') || 'clean',
        topic: params.topic,
        images: params.images,
        language: params.language || settings.get('outputLanguage')
      });
      const baseName = sanitizeFileName(payload.model.deckTitle);
      const mainWindow = getMainWindow();
      const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
        defaultPath: resolveSaveDefaultPath(format === 'pdf' ? `${baseName}.pdf` : `${baseName}-slides.png`),
        filters: format === 'pdf'
          ? [{ name: 'PDF 文档', extensions: ['pdf'] }]
          : [{ name: 'PNG 图片', extensions: ['png'] }]
      });
      if (canceled || !filePath) return { success: false, canceled: true, error: '用户取消保存' };
      const extension = format === 'pdf' ? '.pdf' : '.png';
      const target = filePath.toLowerCase().endsWith(extension) ? filePath : `${filePath}${extension}`;
      return await exportDeck({
        format,
        filePath: target,
        payload,
        sendProgress: (percent, text) => event.sender.send('ppt-progress', { percent, text })
      });
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('generate-ppt-with-images', async (event, payload) => {
    try {
      const params = toPlainObject(payload);
      return await buildPPT({
        ...params,
        customPrimary: params.customPrimary || settings.get('customThemePrimary'),
        customTheme: customThemeOptions(params.customTheme),
        themeMode: params.themeMode || settings.get('themeMode') || 'light',
        diagramStyle: params.diagramStyle || settings.get('diagramStyle') || 'clean',
        density: settings.get('contentDensity'),
        transition: settings.get('slideTransition'),
        language: params.language || settings.get('outputLanguage'),
        sendProgress: (percent, text) => event.sender.send('ppt-progress', { percent, text }),
        saveDialog: async (defaultName) => {
          const mainWindow = getMainWindow();
          const { filePath } = await dialog.showSaveDialog(mainWindow, {
            defaultPath: resolveSaveDefaultPath(defaultName),
            filters: [{ name: 'PowerPoint', extensions: ['pptx'] }]
          });
          return filePath || null;
        }
      });
    } catch (err) {
      return { success: false, error: err.message };
    }
  });
}

module.exports = { register };
