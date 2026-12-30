/* The renderer entry point: the log bridge, the element references and
the state the other renderer scripts share. */

// Diagnostics of the renderer. A packaged build is started from Explorer, so
// there is no console to read and no developer tools to open: every message is
// therefore forwarded into the main process log file as well.
function reportLog(level, parts) {
  const text = parts
    .map((part) => {
      if (part instanceof Error) return part.message || String(part);
      if (part && typeof part === 'object' && part.message) return part.message;
      return String(part ?? '');
    })
    .filter((part) => part !== '')
    .join(' ');
  if (!text) return;
  if (level === 'error') logError(text);
  else logWarn(text);
  try {
    window.electronAPI?.reportLog?.(level, text)?.catch?.(() => {});
  } catch {
    // The bridge may be missing (tests, tooling): the console already has it.
  }
}

function logWarn(...parts) {
  reportLog('warn', parts);
}

function logError(...parts) {
  reportLog('error', parts);
}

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
const densitySelect = document.getElementById('densitySelect');
const transitionSelect = document.getElementById('transitionSelect');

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
const diagramStyleToggle = document.getElementById('diagramStyleToggle');
const diagramStyleBadge = document.getElementById('diagramStyleBadge');

function currentThemeMode() {
  return themeModeToggle?.checked ? 'dark' : 'light';
}

function updateThemeModeLabel() {
  if (themeModeBadge) {
    themeModeBadge.textContent = currentThemeMode() === 'dark' ? '深色系' : '浅色系';
  }
}

function currentDiagramStyle() {
  return diagramStyleToggle?.checked ? 'sketch' : 'clean';
}

function updateDiagramStyleLabel() {
  if (diagramStyleBadge) {
    diagramStyleBadge.textContent = currentDiagramStyle() === 'sketch' ? '手绘草图' : '规整矢量';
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
