const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  generateContent: (params) => ipcRenderer.invoke('generate-content', params),
  repairContent: (params) => ipcRenderer.invoke('repair-content', params),
  critiqueOutline: (params) => ipcRenderer.invoke('critique-outline', params),
  critiqueVisuals: (params) => ipcRenderer.invoke('critique-visuals', params),
  revisePage: (params) => ipcRenderer.invoke('revise-page', params),
  getPreviewModel: (params) => ipcRenderer.invoke('preview-model', params),
  recommendTheme: (params) => ipcRenderer.invoke('recommend-theme', params),
  applyCustomTheme: (hex) => ipcRenderer.invoke('apply-custom-theme', hex),
  renderVisual: (params) => ipcRenderer.invoke('render-visual', params),
  resolveDeckStyles: (params) => ipcRenderer.invoke('resolve-deck-styles', params),
  generatePPTWithImages: (params) => ipcRenderer.invoke('generate-ppt-with-images', params),
  exportDeck: (params) => ipcRenderer.invoke('export-deck', params),
  generateImage: (params) => ipcRenderer.invoke('generate-image', params),
  cancelRequest: (requestId) => ipcRenderer.invoke('cancel-request', requestId),
  listModels: (params) => ipcRenderer.invoke('list-models', params),
  getThemes: () => ipcRenderer.invoke('get-themes'),
  getTemplates: () => ipcRenderer.invoke('get-templates'),
  extractPptxTheme: () => ipcRenderer.invoke('extract-pptx-theme'),
  pickReferenceFile: () => ipcRenderer.invoke('pick-reference-file'),
  saveDraft: (draft) => ipcRenderer.invoke('save-draft', draft),
  loadDraft: () => ipcRenderer.invoke('load-draft'),
  clearDraft: () => ipcRenderer.invoke('clear-draft'),
  saveDraftImage: (dataUrl) => ipcRenderer.invoke('save-draft-image', dataUrl),
  readDraftImage: (name) => ipcRenderer.invoke('read-draft-image', name),
  exportOutline: (params) => ipcRenderer.invoke('export-outline', params),
  importOutline: () => ipcRenderer.invoke('import-outline'),
  openFolder: (filePath) => ipcRenderer.invoke('open-folder', filePath),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  getSettings: () => ipcRenderer.invoke('get-settings'),
  saveSettings: (settings) => ipcRenderer.invoke('save-settings', settings),
  selectOutputDir: () => ipcRenderer.invoke('select-output-dir'),
  onProgress: (callback) => {
    ipcRenderer.on('ppt-progress', (event, data) => callback(data));
  },
  // A packaged build has no developer tools, so the renderer forwards its
  // diagnostics into the main process log file.
  reportLog: (level, message) => ipcRenderer.invoke('report-log', level, message)
});
