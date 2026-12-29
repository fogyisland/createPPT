// Cloud illustration prompt builder shared by the renderer (window.ImagePrompt)
// and unit tests (module.exports). Keeps the prompt deterministic so the same
// page + theme always produces the same art direction.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ImagePrompt = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  const MAX_BULLETS = 3;
  const BULLET_MAX_CHARS = 60;

  function stripHash(value) {
    return String(value || '').trim().replace(/^#/, '');
  }

  function colorSummary(theme) {
    const safeTheme = theme && typeof theme === 'object' ? theme : {};
    const parts = [];
    const primary = stripHash(safeTheme.primary);
    const secondary = stripHash(safeTheme.secondary);
    const accent = stripHash(safeTheme.accent);
    if (primary) parts.push(`主色 #${primary}`);
    if (secondary) parts.push(`辅助色 #${secondary}`);
    if (accent) parts.push(`点缀色 #${accent}`);
    return parts.join('、');
  }

  function pageBullets(pageData) {
    const content = Array.isArray(pageData && pageData.content) ? pageData.content : [];
    return content
      .map((item) => (typeof item === 'string' ? item : (item && item.text) || ''))
      .map((text) => String(text).trim())
      .filter(Boolean)
      .slice(0, MAX_BULLETS)
      .map((text) => (text.length > BULLET_MAX_CHARS ? `${text.slice(0, BULLET_MAX_CHARS)}…` : text));
  }

  function buildCloudImagePrompt(pageData, theme) {
    const safePage = pageData && typeof pageData === 'object' ? pageData : {};
    const title = String(safePage.title || '').trim();
    const summary = String(safePage.summary || '').trim();
    const bullets = pageBullets(safePage);
    const colors = colorSummary(theme);
    return [
      `为演示文稿页面绘制右侧竖版配图。页面主题：${title || '演示文稿'}`,
      summary ? `核心观点：${summary}` : '',
      bullets.length > 0 ? `需要视觉化表达的要点：${bullets.join('；')}` : '',
      colors ? `配色严格使用：${colors}，浅色背景，不要出现其他高饱和颜色。` : '',
      '整套演示统一风格：现代编辑风扁平矢量插画，几何构图，大面积留白，光影克制，高级质感；',
      '画面中不要出现任何文字、字母、数字、Logo 或水印；',
      '竖版构图，主体完全居中：成图最终只保留中央 5:6 竖版区域（上下各约 17% 会被裁掉），因此主体与关键元素必须放在画面正中，上下各留出至少 18% 的纯背景安全区，左右各留出 10% 安全边距，绝不把主体贴近上边或下边，适合放在幻灯片右侧。'
    ].filter(Boolean).join(' ');
  }

  return { buildCloudImagePrompt };
});
