# 本地配图母题库（motifs）

配图**完全由本地代码生成**：`src/main/visual-art.js` 把主题 token + 母题 + 构图方案 + 页面种子渲染成自包含 SVG/HTML，`src/main/visual-renderer.js` 用 Electron 自带的隐藏 `BrowserWindow` 加载并 `capturePage()` 截图，输出 JPEG（q92）data URL。不调用任何生图 API，不需要图像模型配置，不引入 Playwright / sharp。

> 规则来源（用于对齐外部成熟实践）：微软 Copilot 模板规范「Standardize Visual Styles」（一套 PPT 一个视觉语言）、ppt-master `image-generator.md`（`text_policy: none`、`page_role: hero_page / local`）、Russell-cell `PPT-Design-Prompt/DESIGN.md`（插画要表达页面论点、不做文字海报）、Fudan PPT skill（AI 视觉只在真正增强表达时使用，图内不放正文文字）、cobacha/ppt-agent（相邻页不重复同一版式）。

## 母题目录（`MOTIFS`，14 个）

| id | 名称 | 语义提示 | 关键词（用于回退匹配） |
| --- | --- | --- | --- |
| `network` | 连接网络 | 连接、生态、协同、平台 | 生态、协同、连接、网络、平台、合作、团队、系统、互联、智能 |
| `growth` | 增长阶梯 | 增长、提升、成效、业绩 | 增长、提升、成效、效率、业绩、收益、增幅、速度、翻倍、成长 |
| `orbit` | 战略轨道 | 战略、聚焦、愿景、核心 | 战略、聚焦、愿景、核心、定位、使命、全局、长期、格局 |
| `layers` | 分层架构 | 架构、体系、平台、底座 | 架构、体系、平台、底座、能力、基础设施、技术、中台、系统 |
| `wave` | 趋势浪潮 | 趋势、变革、转型、周期 | 趋势、变革、转型、浪潮、周期、演变、迭代、演进、升级 |
| `grid` | 数据矩阵 | 数据、分析、指标、矩阵 | 数据、分析、指标、矩阵、评估、统计、调研、报表、监测 |
| `compass` | 方向罗盘 | 方向、路径、指南、决策 | 方向、路径、指南、决策、导航、路线、怎么走、策略、选择 |
| `flow` | 流程模块 | 流程、实施、落地、步骤 | 流程、实施、落地、步骤、阶段、推进、行动、方案、计划 |
| `spark` | 创新火花 | 创新、洞察、突破、机会 | 创新、洞察、灵感、突破、机会、亮点、价值、赋能、重塑、关键 |
| `horizon` | 未来地平线 | 未来、展望、机遇、新篇 | 未来、展望、机遇、新篇、远景、启航、下一个、三年、明天、希冀 |
| `shield` | 安全护盾 | 安全、合规、风控、保障 | 安全、风控、合规、防护、隐私、保障、信任、稳定、可靠 |
| `puzzle` | 协同拼图 | 整合、模块、方案、闭环 | 拼图、整合、模块、闭环、融合、配套、组合、协同 |
| `hourglass` | 效率时间 | 效率、周期、节奏、里程碑 | 时间、周期、节奏、里程碑、交付、提速、工期、节点 |
| `brain` | 智能引擎 | AI、模型、算法、认知 | 模型、算法、算力、引擎、认知、推理、大模型、芯片、ai |

`describeMotifGuides()` 会把这 14 个母题以「id（名称）：语义提示」写入大纲提示词的 `visual` 字段说明（`ppt-skill.compactMotifList`），模型按页语义选择 id。**提示词示例不得钉死具体取值**（旧示例固定 `horizon/compass/growth` 会让模型照抄，导致整套 PPT 母题雷同），并要求「相邻两页的 visual 不得相同」。

## 选择算法（`selectMotif(page, index, previousMotif, topic)`）

三级回退，保证任何页面都能拿到贴合内容、且不与上一页重复的母题：

1. `normalizeMotif(page.visual || page.motif)` 合法且不等于 `previousMotif` → 直接采用（尊重模型选择）。
2. 否则按关键词计分：先算 `page.title + summary + content`（子串出现次数），**页面无命中时再算 PPT 主题 `topic`**——封面 / 目录 / 章节页自身没有文案，必须靠主题决定，插画才会随主题变化。
3. 仍无命中 → `hashString(topic|pageFingerprint|index)` 确定性选取并顺延避开 `previousMotif`；`pageFingerprint` = `标题#内容主旨#要点`，因此不同文案的页面不会落到同一张插画。
4. `renderer.js` 逐页生成时传递 `previousMotif`，保证相邻页不出现同一母题。

## 整套渲染家族（`resolveDeckStyles`）

- 自动模式（`localVisualStyle = 'auto'`）先按主题 / 内容方向 / 主题明暗解析出 **primary + accent** 两种风格，整套 PPT 锁定这个家族并按页序分配（`styleForPage(index)`，偶数页 primary、奇数页 accent）。**一套 PPT 一个视觉语言**，避免一页一种 3D 风格的拼贴感。
- 用户手动指定风格或 `combo:` 组合时，一律尊重用户选择（`locked: true`）。
- IPC：`resolve-deck-styles` → `preload.window.electronAPI.resolveDeckStyles(params)`；渲染层每批生成前解析一次并缓存。
- 风格抽取必须用 seeded PRNG（`pickDistinctStyle`）：旧的 `(index + hashString(seed)) % pool.length` 依赖 FNV-1a 的低位，雪崩极弱，等价于一个 4 状态自动机沿种子串推进，实测会让整份 PPT 锁死成同一个风格。

## 构图方案（`selectComposition`）

- 四种版式 `center / left / right / bottom` 按页序轮转（相邻页不共用同一版式），主体随之缩放平移。
- **页面角色 `role`**：封面 / 目录页走「海报式氛围构图」——主体缩小下沉（`scale ≈ 0.63`、`dy = 150`）、上方留白、徽章改小圆角方；内容页走「主体构图」。
- 图标徽章位置与形状随版式变化（圆 / 圆角方），不再每页左上角都是同一个圆。

## 结构层（`extractStructure` + `drawStructureLayer`）

**图内绝不重复幻灯片正文文字**（专业 deck 规范一致要求）：生成图若把要点文字再抄一遍，就像幻灯片的截图。因此页面内容只以「结构与数值」进入画面：

| 页面特征 | 结构 | 画法 |
| --- | --- | --- |
| ≥2 条「标签：数字」要点（如 `2024 年：180 亿`） | `bars` | 横向柱状 / 纵向条形，柱长 ∝ 数值，**不画标签** |
| ≥3 条要点 | `steps` | 递进路径块，数量 = 步骤数 |
| 其余 | `arc` | 克制的同心弧线 |

结构层绘制在主体之后（形成景深），`flow` 母题除外（它自己的卡片已经表达流程，卡片内文字已移除，只保留 01–04 步骤编号与抽象条块）。

## 画面生成（`visual-art.js`）

- 画布固定 `1000 × 1200`（5:6 竖版），`preserveAspectRatio="xMidYMid slice"`。
- **统一 5:6 画幅**：封面右栏、图文分栏（`split`）、破框满出血（`bleed`）与预览图窗全部使用 `imageFrameWidth()` 推导的同一比例（PPTX 4.6875 × 5.625 in，预览宽 46.875%），`cover` 裁切因此不再切掉画面；云端成图按 `image-localizer.cropRectToAspect` 居中裁到 5:6，提示词同时要求「主体完全居中 + 上下各留 18% 安全区」。
- 种子：`seededRandom(seed)`，`seed = topic|pageFingerprint|index|motif|v{variant}`（或调用方传入的 seed）；`pageFingerprint` 含标题 + 内容主旨 + 全部要点，**改稿后必然换图**；`variant` 为重绘变体号（批量生成每轮 +1，单页「重绘配图」沿用并 +1，切换主题时沿用原变体以保持构图只换配色）。同页同文案同变体**逐像素确定**，文案或变体变化则构图明显不同。
- 调色板 `buildPalette(theme)`：
  - `deepA = mix(secondary, #070B14, 0.6)`、`deepB = mix(primary, #070B14, 0.8)`、`deepC = mix(accent, #070B14, 0.72)` 组成背景渐变；
  - `glow = accent`（光晕）、`soft = mix(accent, #FFFFFF, 0.35)`（次级元素）、`hot = ensureContrast(accent, deepB, 4.2, onPrimary)`（高亮元素）。
- 公共层：`svgDefs`（`bg` 线性渐变、`halo` 径向光晕、`main` / `bar` 主体渐变、`fade` 底部压暗、`grid` 56px 网格纹理、`blur` 高斯模糊滤镜）→ `backgroundLayer` → `specialAccents` → **结构层** → 各母题 `draw*` → `iconBadge` → `frameLayer`（四角细框 + 左下标题胶囊）→ `accentDots`（随机小点）。
- 画面中**不出现正文文字、Logo**；唯一文字是左下角标题胶囊（母题/页面标题，用于让插画与幻灯片对得上），`aria-label` 仅为母题中文名。
- `horizon` 母题有 3 个变体（太阳地平线 / 传送门 / **天际线**），封面因此不再是「每套都是一个大球」。
- `buildVisualHtml({theme, page, index, motif, seed, style, topic, direction, variant, previousStyle, role})` 返回 `{ motif, style, html }`，`html` 为自包含文档（内联 `<style>`，无脚本、无外链、无字体请求），可被 CSP（`style-src 'unsafe-inline'; img-src data:`）放行。

## 图标徽章（`visual-icons.js`）

- `selectIconId(page, motifId, topic)` 按关键词挑语义图标（Lucide 风格 24×24 路径），关键词在**标题 + 主旨 + 要点 + PPT 主题**中匹配。
- 英文 / 缩写关键词必须**词边界匹配**（`countKeyword`）：否则 `ai` 会命中 `email / detail / available`，导致整套 PPT 出现同一个 CPU 图标；中文关键词仍按子串匹配。
- 无命中时回退 `MOTIF_ICON_FALLBACK[motifId]`。
- `renderIconBadge(cx, cy, radius, iconId, p, { shape })` 支持 `circle` / `squircle` 两种形状，位置由构图方案决定。

## 截图服务（`visual-renderer.js`）

- 懒加载单例隐藏窗口：`show: false, frame: false, skipTaskbar: true, useContentSize: true`，`webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false, paintWhenInitiallyHidden: true }`；禁止新窗口与导航。
- `captureHtml(html, {width, height})`：`loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html))` → 等待 60ms 首帧稳定 → `webContents.capturePage()` → `toJPEG(92)`；`withTimeout` 20s 超时，失败抛出带中文上下文的错误。
- `renderVisual({theme, page, index, motif, previousMotif, previousStyle, style, topic, direction, variant, role})` 返回 `{ dataUrl: 'data:image/jpeg;base64,...', motif, style }`。
- 注意事项：Windows 高分屏下 `capturePage` 返回物理像素（如 175% 缩放时 1000×1200 CSS 像素 → 1750×2100），JPEG 单张约 150–250KB；`main.js` 在主窗口关闭与 `before-quit` 时调用 `disposeVisualRenderer()`，否则隐藏窗口会阻止应用退出。

## IPC 与前端链路

- `preload.js`：`window.electronAPI.renderVisual(params)` → `ipcRenderer.invoke('render-visual', params)`；`window.electronAPI.resolveDeckStyles(params)` → `'resolve-deck-styles'`。
- `ipc-handlers.js`：`render-visual` 用 `resolveTheme(themeId, customPrimary || settings.customThemePrimary)` 取主题，调用 `renderVisual`，返回 `{success:true, dataUrl, motif, style}` 或 `{success:false, error}`；`resolve-deck-styles` 返回 `{success:true, primary, secondary, locked}`。
- `renderer.js`：
  - `resolveDeckStyleFamily()` 每批生成前解析一次整套风格，`styleForPage(index)` 决定该页用 primary 还是 accent；用户手动指定风格时不解析。
  - `illustrationPage(pageData, index)`：**封面页显示的是演示标题 `content.title`**，不是大纲第 1 页的 `outline[0].title`，因此封面插画改用演示标题，否则会出现「标题页标题和绘制结果不一致」；云端生图的 prompt 同样使用该标题。
  - `illustrationRole(index)`：`cover` / `toc` / `content`，决定构图角色。
  - `generateLocalImageForPage` 写入 `generatedImages[index]` 与 `generatedImageMeta[index]`（`motif / style / provider / variant / key`）并渲染预览；结果经 `generate-ppt-with-images` 的 `images` 传给 builder。
  - **目录页判定必须与主进程一致**：只有标题命中 `目录 / 议程 / Contents / Agenda` 的页面才是目录页（`src/toc-rules.js` 为单一事实源，主进程 `slide-content.isTocPage`、渲染层 `isTocOutlineIndex`、编辑器操作 `outline-ops` 共用）。内置 Skill 不强制目录页，写死 `index === 1` 会静默吞掉第 2 页的配图并锁死其编辑操作。
- 引擎开关（设置 → 配图方式）：按钮为「本地生图」「基于云端 AI 生图」，对应 `settings.imageProvider = 'local' | 'cloud'`（默认 `local`）。`local` 调用 `render-visual`；`cloud` 需填写图像模型并按共享 / 独立配置调用 `generate-image`（仅限支持 OpenAI images/generations 的端点），配置类错误立即中止整批生成并提示改用本地生图。
- 生成 PPT 时 `ppt-builder.loadSlideImage` 识别 `data:image/jpeg;base64,...`，`getDataUriDimensions`（`image-meta.js`）解析 JPEG SOF 得到真实宽高，再由 `addCoverImage` 居中裁切，绝不拉伸；因插画框与画布同为 5:6，正常情况下裁切量为 0。

## 回归测试

`tests/visual-art.test.js` 覆盖：母题目录完整性、显式母题优先、关键词与主题回退、相邻页不重母题、风格家族锁定、图内不重复正文文字、数字驱动柱状图、步骤结构、徽章形状与词边界图标、封面 / 目录角色构图、`horizon` 多变体、种子可复现性。`tests/toc-rules.test.js` 覆盖目录页判定。
