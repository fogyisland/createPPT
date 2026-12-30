# 本地配图母题库（motifs）

配图**完全由本地代码生成**：`src/main/visual-art.js` 把主题 token + 母题 + 页面种子渲染成自包含 SVG/HTML，`src/main/visual-renderer.js` 用 Electron 自带的隐藏 `BrowserWindow` 加载并 `capturePage()` 截图，输出 JPEG（q92）data URL。不调用任何生图 API，不需要图像模型配置，不引入 Playwright / sharp。

## 母题目录（`MOTIFS`）

| id | 名称 | 语义提示 | 关键词（用于回退匹配） |
| --- | --- | --- | --- |
| `network` | 连接网络 | 连接、生态、协同、平台 | 生态、协同、连接、网络、平台、合作、团队、系统、互联、智能 |
| `growth` | 增长阶梯 | 增长、提升、成效、业绩 | 增长、提升、成效、效率、业绩、收益、速度、翻倍、成长 |
| `orbit` | 战略轨道 | 战略、聚焦、愿景、核心 | 战略、聚焦、愿景、核心、定位、使命、全局、长期、格局 |
| `layers` | 分层架构 | 架构、体系、平台、底座 | 架构、体系、平台、底座、能力、基础设施、技术、中台、系统 |
| `wave` | 趋势浪潮 | 趋势、变革、转型、周期 | 趋势、变革、转型、浪潮、周期、演变、迭代、演进、升级 |
| `grid` | 数据矩阵 | 数据、分析、指标、矩阵 | 数据、分析、指标、矩阵、评估、统计、调研、报表、监测 |
| `compass` | 方向罗盘 | 方向、路径、指南、决策 | 方向、路径、指南、决策、导航、路线、策略、选择 |
| `flow` | 流程模块 | 流程、实施、落地、步骤 | 流程、实施、落地、步骤、阶段、推进、行动、方案、计划 |
| `spark` | 创新火花 | 创新、洞察、突破、机会 | 创新、洞察、灵感、突破、机会、亮点、价值、赋能、重塑、关键 |
| `horizon` | 未来地平线 | 未来、展望、机遇、新篇 | 未来、展望、机遇、新篇、远景、启航、下一个、三年、明天 |

`describeMotifGuides()` 会把这 10 个母题以「id（名称）：语义提示」写入大纲提示词的 `visual` 字段说明，模型按页语义选择 id。

## 选择算法（`selectMotif(page, index, previousMotif)`）

1. `normalizeMotif(page.visual || page.motif)` 合法则直接使用（大小写不敏感）。
2. 否则按关键词在 `page.title + content` 中计分（子串出现次数）；最高分若有多个同分，取目录顺序靠前者；若最高分母题等于 `previousMotif`，改选下一个有分的不同母题。
3. 全部无命中时用 `hashString(pageFingerprint(page) + '#' + index)` 确定性选一个，若与 `previousMotif` 相同则顺延一个；`pageFingerprint` = `标题#内容主旨#要点`，因此不同文案的页面不会落到同一张插画。
4. `renderer.js` 在 `generateAllImages` 中逐页生成并传递 `previousMotif`，保证相邻页不出现同一母题。

## 画面生成（`visual-art.js`）

- 画布固定 `1000 × 1200`（5:6 竖版），`preserveAspectRatio="xMidYMid slice"`，主体集中在画面中部 `y≈300–1000`。
- **统一 5:6 画幅**：封面右栏、图文分栏（`split`）、破框满出血（`bleed`）与预览图窗全部使用 `imageFrameWidth()` 推导的同一比例（PPTX 4.6875 × 5.625 in，预览宽 46.875%），`cover` 裁切因此不再切掉画面；云端成图按 `image-localizer.cropRectToAspect` 居中裁到 5:6，提示词同时要求「主体完全居中 + 上下各 18% 安全区」。
- 种子：`seededRandom(seed)`，`seed = topic|pageFingerprint|index|motif|v{variant}`（或调用方传入的 seed）；`pageFingerprint` 含标题 + 内容主旨 + 全部要点，**改稿后必然换图**；`variant` 为重绘变体号（批量生成每轮 +1，单页「重绘配图」沿用并 +1，切换主题时沿用原变体以保持构图只换配色）；`hashString` 为 FNV-1a，随机数生成器为 `Math.imul` 混合。同页同文案同变体**逐像素确定**，文案或变体变化则构图明显不同。
- 调色板 `buildPalette(theme)`：
  - `deepA = mix(secondary, #070B14, 0.6)`、`deepB = mix(primary, #070B14, 0.8)`、`deepC = mix(accent, #070B14, 0.72)` 组成背景渐变；
  - `glow = accent`（光晕）、`soft = mix(accent, #FFFFFF, 0.35)`（次级元素）、`hot = ensureContrast(accent, deepB, 4.2, onPrimary)`（高亮元素）。
- 公共层：`svgDefs`（`bg` 线性渐变、`halo` 径向光晕、`main` / `bar` 主体渐变、`fade` 底部压暗、`grid` 56px 网格纹理、`blur` 高斯模糊滤镜）→ `backgroundLayer` → 各母题 `draw*` → `frameLayer`（圆角细框 + 左上三圆点）→ `accentDots`（5 个随机小点）。
- 画面中**不出现任何文字、字母、数字、Logo**；`aria-label` 仅为母题中文名。
- `buildVisualHtml({theme, page, index, motif, seed, style, topic, direction, variant})` 返回 `{ motif, style, html }`，`html` 为自包含文档（内联 `<style>`，无脚本、无外链、无字体请求），可被 CSP（`style-src 'unsafe-inline'; img-src data:`）放行。

## 截图服务（`visual-renderer.js`）

- 懒加载单例隐藏窗口：`show: false, frame: false, skipTaskbar: true, useContentSize: true`，`webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false, paintWhenInitiallyHidden: true }`；禁止新窗口与导航。
- `captureHtml(html, {width, height})`：`loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html))` → 等待 60ms 首帧稳定 → `webContents.capturePage()` → `toJPEG(92)`；`withTimeout` 20s 超时，失败抛出带中文上下文的错误。
- `renderVisual({theme, page, index, motif, previousMotif})` 返回 `{ dataUrl: 'data:image/jpeg;base64,...', motif }`。
- 注意事项：Windows 高分屏下 `capturePage` 返回物理像素（如 175% 缩放时 1000×1200 CSS 像素 → 1750×2100），JPEG 单张约 150–250KB；`main.js` 在主窗口关闭与 `before-quit` 时调用 `disposeVisualRenderer()`，否则隐藏窗口会阻止应用退出。

## IPC 与前端链路

- `preload.js`：`window.electronAPI.renderVisual(params)` → `ipcRenderer.invoke('render-visual', params)`。
- `ipc-handlers.js`：`render-visual` 用 `resolveTheme(themeId, customPrimary || settings.customThemePrimary)` 取主题，调用 `renderVisual`，返回 `{success:true, dataUrl, motif}` 或 `{success:false, error}`。
- `renderer.js`：`generateLocalImageForPage` 写入 `generatedImages[index]` 并渲染预览；`generateAllImages` 跳过目录页（index 1）与章节页会自然出图；结果经 `generate-ppt-with-images` 的 `images` 传给 builder。
- 引擎开关（设置 → 配图方式）：按钮为「本地生图」「基于云端 AI 生图」，对应 `settings.imageProvider = 'local' | 'cloud'`（默认 `local`）。`local` 调用 `render-visual`；`cloud` 需填写图像模型并按共享 / 独立配置调用 `generate-image`（仅限支持 OpenAI images/generations 的端点），配置类错误立即中止整批生成并提示改用本地生图。
- 生成 PPT 时 `ppt-builder.loadSlideImage` 识别 `data:image/jpeg;base64,...`，`getDataUriDimensions`（`image-meta.js`）解析 JPEG SOF 得到真实宽高，再由 `addCoverImage` 居中裁切，绝不拉伸；因插画框与画布同为 5:6，正常情况下裁切量为 0。
