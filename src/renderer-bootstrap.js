/* The entry actions: the manual outline, the global click handler and the
"open the output folder" button. */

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
    if (result && result.success === false) logWarn('打开外部链接失败:', result.error);
  }).catch((err) => logWarn('打开外部链接失败:', err.message || err));
});

document.getElementById('openFolderBtn')?.addEventListener('click', () => {
  const folderPath = outputPath.textContent;
  if (!folderPath) {
    showError('尚未设置输出目录');
    return;
  }
  window.electronAPI.openFolder(folderPath).then((result) => {
    if (result && result.success === false) showError(result.error || '无法打开文件夹');
  }).catch((err) => showError(`无法打开文件夹：${err.message || err}`));
});
