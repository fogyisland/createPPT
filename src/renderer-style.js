/* The illustration style picker: the style catalogue, the preset
combinations and the modal that lets the user mix them. */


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
      .catch((err) => logWarn('保存配图风格失败:', err.message || err));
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
        .catch((err) => logWarn('切换风格重绘配图失败:', err.message || err));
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
