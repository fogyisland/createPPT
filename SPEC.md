# Booming AI PPT 生成器 - 规格说明书

> 本文档描述当前代码的真实行为；设计规范（版式 / 主题 / 配图 / 质检）以 `.claude/skills/ppt-design/SKILL.md` 为单一事实来源。

## 1. 项目概述

- **项目名称**：Booming AI PPT 生成器（npm 包名 `ai-ppt-generator`，`appId: com.aippt.generator`，保留以兼容既有用户数据目录）
- **类型**：Electron 桌面应用（Windows 为主，可打包 macOS / Linux）
- **作者 / 仓库**：fogyisland · <https://github.com/fogyisland/createPPT>
- **核心流程**：主题（+ 参考资料 / 内容方向 / 内容密度 / 主题 / 页数）→ AI 生成大纲 → 可编辑（实时 16:9 预览、单页 AI 改稿、质检修复、增删排序）→ 配图（本地生图 / 云端 AI 生图）→ 导出 `.pptx` / PDF / PNG

## 2. 技术栈

- **运行时**：Electron 37（Chromium 138 + 内置 Node 22），渲染层纯 HTML / CSS / JavaScript + Bootstrap 5（本地打包）
  - Node 运行时随安装包一起分发，用户**不需要额外安装 Node.js**
  - 从 Electron 28（Node 18）升上来的直接原因：Node 18 不支持 `require(esm)`，
    而 `@antv/infographic` 依赖的 `lodash-es` 是 ESM —— 信息图在旧运行时里**每次都渲染失败**并退回普通版式；
    Node 22 起 `require(esm)` 可用，该路径已实测恢复（详见 `docs/INTEGRATION.md` §3.9）
- **AI 接口**：兼容 OpenAI Chat Completions 的文本端点；生图可选本地引擎或 OpenAI `images/generations` 兼容端点
- **PPT 生成**：PptxGenJS 4
- **设置存储**：`userData/settings.json`，API Key 经 `safeStorage` 加密
- **测试**：vitest 4；**代码检查**：ESLint 10 flat config；**打包**：electron-builder（Windows NSIS / macOS dmg+zip / Linux AppImage+deb），`electron-updater` 懒加载用于打包版自动更新
- **无额外重依赖**：不引入 zod、openai SDK、Playwright、sharp、pdf-parse、mammoth、pdfjs 等；docx / pptx / pdf / zip **读取**均自研（仅用 Node 内置 `zlib`）
- **例外（jszip）**：PptxGenJS 写出的 PPTX 需要在写盘前改写 OOXML（Morph 转场、矢量插画兜底 PNG），
  这一步的 **写入** 用 `jszip`（MIT，876 KB，已在安装包内，体积不增）；**读取** 侧仍是自研的 `zip-reader.js`。
  若要彻底去掉它，需为 `zip-reader.js` 补一个同源的 zip 写入器（见 `docs/INTEGRATION.md` §2.1）

## 3. 界面结构

- **窗口**：启动时先显示无边框 Splash 画面（`src/splash.html`，文案「Booming AI PPT 生成器 / 你的最佳工作助手」，至少展示 1.1 秒，主窗口 `ready-to-show` 后自动切换；加载失败不阻塞主窗口）；主窗口初始 1240×820，最小 960×640，标题与图标来自 `src/assets/app-icon.png`；窗口位置与大小写入 `userData/window-state.json` 并在下次启动恢复，单实例锁保证重复启动时聚焦已有窗口
- **顶部**：应用名「Booming AI PPT 生成器」+ 标签导航 `[创建 PPT] [设置] [关于] [帮助]`
- **创建 PPT（左栏）**：PPT 主题输入、场景模板选择（6 套 + 不套用）与「导入 .pptx 主题」、参考资料上传（docx / pptx / pdf）与解析状态、内容方向选择（9 项）、内容语言选择（auto / zh / en）、配色主题网格（19 套）、品牌主色输入、页数滑块（3–20）、生成内容 / 跳过 AI 直接生成基础大纲、首页 Star 提示
- **大纲与编辑（右栏）**：从主题开始的空状态 → 生成后显示编辑器（启动时若存在本地草稿则显示恢复横幅）：
  - 标题栏：演示标题、AI 质检修复、生成配图、补齐缺图、生成 PPT
  - 子栏：导出 PDF、导出 PNG、导入大纲、导出 JSON、导出 Markdown、新增页、取消配图
  - 页卡列表：每页左侧字段（标题 / 内容主旨 / 内容要点 / 演讲备注 / AI 改写 / 配图缩略图 / 上移下移复制删除 / 重绘配图），右侧 16:9 实时预览
- **设置**：模型服务（Endpoint、API Key、模型名称 + 可用模型列表、Temperature、Max Tokens、思考强度）、输出设置（默认输出路径）、配图方式（本地生图 / 云端 AI 生图；共享配置 / 独立配置）
- **关于**：项目信息（作者 fogyisland、仓库地址）、打赏（`receiveMark.jpg`）、Star 提示、能力清单
- **帮助**：紧邻「关于」的帮助页，完整操作指南（11 节：快速上手、创建页各控件、编辑器工具栏与子栏、逐页可改项、配图、设置页、导出与放映、常见问题）
  - 左侧目录由正文标题自动生成，随滚动高亮当前章节；点击目录项平滑滚动到对应小节
  - 指南正文放在 `src/help-content.js`（HTML 字符串），页面逻辑在 `src/renderer-help.js`
  - 编辑器子栏另有「帮助」按钮，直接跳到「编辑器 · 每一页能改什么」

## 4. 工作流程

1. **输入**：主题、页数、主题配色（可选品牌主色 / 场景模板 / 从 `.pptx` 提取的主题）、内容方向、内容语言（默认跟随主题自动判断）、参考资料（可选）
2. **生成大纲**：构造提示词（页数结构：封面—目录—分节主体（章节页 + 内容页）—总结与行动，正文必须有「节」结构：≥5 页至少 1 个章节页、按正文页数递增，最后一页固定「总结与行动」，导出时自动追加「Thanks」结尾页，并注入内容方向与语言要求）→ 调用模型 → `json-repair.js` 修复 → `outline-schema.js` 归一化 → `slide-qa.js` 审计（占位文本、标题过长、要点过多等），必要时自动重试；编辑后草稿自动保存至 `userData/draft.json`。对话请求默认携带 `reasoning_effort`（默认 `none`）关闭推理型模型的思考 token，网关以 400/422 拒绝该字段时自动去掉重试；若模型回复为空 / 无 JSON / 被截断，逐次提升输出预算重试（推理型模型首次 `max_tokens` 为 0 有效内容时直接提到 ≥ 12000，超时 90s→180s），仍不可用则抛出带原因的错误，绝不生成占位大纲
3. **编辑**：修改标题 / 主旨 / 要点 / 备注 → 实时预览；新增 / 删除 / 上移 / 下移 / 复制页面（封面与目录锁定）；大纲 JSON / Markdown 导入导出；单页 AI 改稿（整页替换并清空该页配图）；AI 质检修复（只重写有问题的页）
4. **配图**：仅封面与普通文案页（`statement / cards / bullets`）生成配图，数据图表 / 表格 / 流程 / 对比 / 时间线 / 分层 / 漏斗 / 多维要点 / 章节页始终保留数据版式；本地生图（14 个矢量母题 + 整套渲染家族 + 构图轮转 + 数字驱动的结构层，Chromium 离屏渲染 JPEG，切换主题自动重绘）或云端生图（`images/generations`，画幅降级 + 重试 + 3 路并发，远程 URL 本地化为 JPEG）；配图带过期指纹提示，支持单页重绘、补齐缺图与取消整批生成
5. **导出**：`.pptx`（PptxGenJS，16 种内容版式 + 封面 3 变体 + 目录 / Thanks 结尾页 + 备注）、PDF（`printToPDF`）、PNG（逐页 `capturePage`，1280×720）；导出与预览共用 `buildPreviewModel` 与同一语言标签

## 5. 大纲结构

`content = { title, outline: Page[] }`，`Page` 经过 `normalizePage` 归一化：

| 字段 | 约束 |
| --- | --- |
| `title` | 必填，≤ 60 字 |
| `summary` | 内容主旨，≤ 100 字；封面作副标题，目录页可空 |
| `content` | `string[]`，每条 ≤ 140 字，支持 `数值 标签`（指标）、`标签\|数值`（图表，标题含趋势类词画折线、占比类词画饼图）、`列1\|列2\|…` 多行等宽表格（首行表头，2–5 列、2–7 行）、`第一步：…`（步骤）、`对象：说明`（对比）等约定写法 |
| `notes` | 演讲备注，≤ 400 字，写入 PowerPoint 备注页 |

- 页数上限 40；封面为第 1 页，第 2 页固定为自动排版的目录页（大纲 ≥ 2 页时）；导出时末尾追加「Thanks」结尾页（中 / 英模式标题均为 `Thanks`，副标题随内容语言切换）。
- 正文分节：总页数 ≥ 5 时大纲至少包含 1 个章节页（`第X部分 …`），页数越多按正文页数递增（`chapterBudget`），每章 = 1 个章节页 + 1–4 个内容页；章节页用于生成目录与形成「节」结构，避免整稿平铺缺少重点。
- 内容方向：`contentDirection` 默认 `auto`，9 个方向定义在 `src/main/content-directions.js`，`index.html` 选项由测试强制同步。
- 内容语言：`outputLanguage` 默认 `auto`（根据主题 / 标题中的 CJK 字符自动判定中 / 英），或显式 `zh` / `en`；语言同时约束提示词输出与版式文案（`deck-labels.js` 提供的目录、内容主旨、关键洞察、极差 / 占比、结尾页副标题等标签）。

## 6. 版式系统

`selectContentLayout` 判定顺序：`section → stats → chart / line / pie / funnel（parseChartSeries 命中；标题含漏斗 / 转化 / 金字塔 / 阶梯且数值单调走 funnel，否则含趋势 / 走势 / 变化 / 增长画折线 line，含占比 / 比例 / 构成 / 分布 / 份额画饼图 pie，其余条形 chart）→ table → steps → timeline_horizontal → layer_stack → bento_asymmetric → compare → image（有配图且为普通文案页）→ statement → cards → bullets`。
图表类型由标题决定（`detectChartKind`）：`环形/环图/doughnut` → 环形图，`占比/构成/分布` → 饼图，`面积/area` → 面积图，`趋势/走势/增长` → 折线，其余 → 条形。环形与面积只是同数据的另一种图表类型，版式名不变（饼图版式 / 折线版式），因此预览与导出共用同一套判定，类型在主进程解析后随描述符下发。
语义版式（时间线 / 分层架构 / 非对称 Bento / 漏斗金字塔）渲染位于 `slide-layouts-semantic.js`，解析函数 `parseTimeline / parseLayerStack / parseBento / parseFunnel` 位于 `slide-content.js`；封面按标题哈希确定性选取 `split / bleed / band` 三种变体（有封面配图强制 `split`），`image` 无 `summary` 时使用 `bleed` 满出血 + 半透明大序号。
`slide-preview.js` 的 `contentDescriptor` 与 `slide-layouts.js` / `slide-layouts-extra.js` / `slide-layouts-semantic.js` 的渲染必须同步扩展；`preview-render.js` 只负责把描述符画成 16:9 HTML，不重复版式判断。版式文案通过 `theme.labels`（`deck-labels.js`）按内容语言取词，`preview-render.js` 仅保留中文兜底常量。

### 6.1 字号自适应与溢出判断

`slide-kit.js` 的 `estimateTextLines` 按**真实换行规则**估算行数：拉丁单词不可断开，整词换行；CJK 字符可任意断行；
估算同时计入粗体（×1.05）与字距（`charSpacing`，磅）。`fitFontSize` 在此基础上逐级缩小字号直到放得下，
但不低于调用方给的 `minSize`（正文 11pt）。

早先的实现用"总宽度 ÷ 框宽"估算，等于假设完美装填；英文长词不能断行时真实行数更多，
旧算法因此**低估**行数 —— 中英混排的窄栏（卡片、图注）恰恰是最容易溢出的地方。
新实现在 2.2 英寸栏宽下对纯英文段落多算 1 行，与渲染结果一致。

`slide-qa.js` 另有一条溢出审计：要点在最小字号下仍高于要点区高度（约 3.2 英寸）时给出告警，
让用户在导出前就知道这一页放不下。

## 7. 主题系统

- 19 套内置主题（corporate / midnight / emerald / forest / minimal / nordic / peach / lavender / gradient / sunset / ocean / coral / gold / burgundy / slate / teal / mango / violet / mint）
- 每套主题派生令牌：`surface / line / muted / primaryText / onPrimary / accentOnPrimary / accentOnLight / ...`
- 对比度硬门槛：muted ≥ 4.5、primaryText ≥ 3.0、onPrimary ≥ 3.5、accentOnPrimary ≥ 2.1、accentOnLight ≥ 2.4
- `createCustomTheme(primary, name, options)`：由主色与可选调色板派生完整令牌；浅背景（亮度 ≥ 0.78）与高对比文本（≥ 7:1）才被采纳，字体名经白名单清洗后成为 `font` / `numFont`；`resolveTheme(themeId, customPrimary, customTheme)` 第三参传入调色板
- 场景模板：`templates.js` 内置 6 套模板（consulting / review / training / pitch / launch / academic），每套绑定 `themeId + direction + pages`；`extractPptxTheme` 读取 `.pptx` 的 `ppt/theme/theme1.xml` 并映射为 `{ primary, secondary, accent, bg, text, font }`，经 `apply-custom-theme` 持久化到 `customThemePrimary` + `customThemePalette`
- `recommendTheme` 按主题关键词推荐

## 8. 配图引擎

| 引擎 | 实现 | 说明 |
| --- | --- | --- |
| 本地生图（默认） | `visual-art.js` + `visual-renderer.js` | 14 个母题（由页面内容 / PPT 主题自动选择）→ 隐藏 BrowserWindow `capturePage` → JPEG q92；离线、无密钥；画布固定 1000×1200（5:6） |
| 云端 AI 生图 | `ai-service.js` `generateImage` | 仅向 `images/generations` 发请求；共享 / 独立配置；图像模型必填；401 / 403 / 400 / 422 立即中止整批；提示词要求主体完全居中并留安全区 |
| 语义图示 | `diagram-engine.js` | 12 种图示母题（循环 / 辐射 / 四象限 / 维恩 / 树 / 阶梯 / 金字塔 / 支柱 / 之字 / 对比 / 网格 / 折线），由页面标题与要点语义判定；与 16:9 预览共用同一套形状表 |
| Mermaid 图 | `mermaid-adapter.js` | `pele` 在进程内解析为中性形状表，不调用外部服务 |
| AntV 信息图 | `infographic-catalog.js` + `infographic-adapter.js` | 大纲可带 `diagram.kind = "infographic"` 与一段 DSL（`infographic <模板 id>` + `data` 块）；**21 个实测可渲染模板**按 4 个家族分组播报给模型（`sequence` / `list` / `chart` / `compare`），各家族的数据键与条目字段随模板一起给出；渲染失败退回普通版式并写日志 |

**信息图模板目录**：`@antv/infographic@0.2.20` 共 276 个模板，但只有 **143 个**在当前版本能真正渲染出来 ——
`hierarchy` 家族的 SSR 路径有循环依赖（`mindmap is not a function`），`relation` 家族的布局在 SSR 下不收敛（超时），
`quadrant-*` 三个已被上游标记废弃。因此只向模型播报 `list`（29）/ `sequence`（83）/ `chart`（11）/ `compare`（20）四个家族的代表模板；
`compare` 家族的二分与左右对比变体需要嵌套 `children`，其余用扁平条目。
清单由 `tests/infographic-catalog.test.js` 逐个渲染校验，升级依赖后用 `RUN_FULL_INFOGRAPHIC_SWEEP=1` 复核全量。

**统一画幅（5:6）**：本地画布、云端成图与所有插画框使用同一比例（`visual-art.CANVAS_ASPECT = 1000/1200`）。封面右栏、图文分栏、破框满出血栏与预览图窗一律为 5:6（PPTX 4.6875 × 5.625 in，预览宽 46.875%），因此 `cover` 裁切不再切掉画面；云端返回的其它比例（如 2:3）会先在 `image-localizer.cropRectToAspect` 居中裁切到 5:6 再入库，保证预览与导出完全一致。

**跨页多样性（本地生图）**：母题由大纲 `visual` 指定，缺失时按「页面关键词 → 主题关键词 → 确定性哈希」回退，并始终避开上一页的母题；整套演示先解析出一个渲染家族（`resolveDeckStyles` → primary + accent 两种风格，按页序分配，用户手动指定时一律尊重用户），保证「一套 PPT 一个视觉语言」；构图由 `selectComposition` 在 `center / left / right / bottom` 四种版式中按页序轮转，主体随之缩放平移，封面与目录页走海报式氛围构图（主体缩小下沉）；图内不重复正文文字，页面里的数字序列画成柱状 / 条形、步骤列表画成递进路径块（`extractStructure` + `drawStructureLayer`），只取结构与数值；图标徽章的位置与形状（圆 / 圆角方）随之变化；英文关键词按词边界匹配（`ai` 不会命中 `email / detail`）。目录页判定以标题为准（`目录 / 议程 / Contents / Agenda`），渲染层不再写死第 2 页。插画文字与幻灯片文字保持一致：封面显示的是演示标题 `content.title`，渲染层用 `illustrationPage()` 把封面插画的页标题替换为该标题，云端生图 prompt 同样引用该标题。

### 8.1 当前边界（已知限制）

1. **数据页不配图**：只有封面与普通文案页（`statement / cards / bullets`）会生成配图。指标、图表、表格、流程、对比、时间线、分层、漏斗、多维要点、章节页始终保留数据版式，即使已有配图也不被 `image` 版式覆盖——刻意保证"数据不被插画遮挡"。批量生成时会统计为「已跳过 N 页数据/章节版式」。若要改变，需新增"插画放在角落 / 下方留白区"的浅层叠加版式，而不是覆盖数据版式。
2. **插画只表达结构与数值，不表达文字**：图内不重复幻灯片正文（生成图若把要点文字再抄一遍就像幻灯片截图），唯一的文字是左下角标题胶囊（与该页标题一致，封面用演示标题 `content.title`）。语义由母题 + 语义图标徽章 + 数字柱 / 步骤块承担，因此同一母题在不同页面上仍可能"看起来相似"，差异主要来自构图版式（居中 / 左置 / 右置 / 下沉）与数值结构。
3. **内容贫乏页的母题靠 PPT 主题推导**：封面、目录、章节页自身没有正文要点，母题回退到 PPT 主题关键词，所以它们的插画随**整套演示的主题**变化，而不会随该页一句话变化。
4. **自动风格是"家族"而非逐页随机**：自动模式锁定 primary + accent 两种风格并按页序分配，保证一套 PPT 一个视觉语言；需要更自由的手工混搭时，须在设置里显式选择 `combo:` 风格组合。
5. **云端生图与本地引擎规则不同**：云端路径按提示词出图（主体居中 + 上下 18% 安全区），文字与语义完全交给模型，不保证"图内无文字"，也不参与本地引擎的母题 / 构图 / 家族规则。

## 9. 导出

- **PPTX**：`ppt-builder.js`，10 × 5.625 英寸，封面 / 目录 / 内容 / 结尾页（标题固定 `Thanks`）+ notes；目录标题、洞察面板、表格文案与结尾页副标题随内容语言切换
- **PDF / PNG**：`export-service.js` + `src/export.{html,css}` + `src/export-render.js`，隐藏窗口加载预览渲染器，与屏幕预览共用 `buildPreviewModel`
  - PNG：按 `文件名-01.png` 起逐页输出到所选目录
  - PDF：页面 13.333×7.5 英寸，`printBackground`，无页边距

### 9.1 PPTX 后处理（OOXML）

`pptx-ooxml.js` 在 PptxGenJS 写完之后直接改写 OOXML，处理两件 PptxGenJS 不支持的事：

| 能力 | 实现 |
|---|---|
| **页面切换** | 14 种：morph / fade / push / wipe / cut / dissolve / split / zoom / circle / diamond / plus / wedge / newsflash / none。写入 `<p:transition>`（按 ECMA-376 的 `cSld → clrMapOvr → transition → timing → extLst` 顺序插入）；morph 是微软扩展，用 `mc:AlternateContent` 包裹，旧版 PowerPoint 与 WPS 自动降级为淡入淡出。第 1 页不带切换 |
| **矢量插画** | 本地插画引擎产出的是 SVG，但 PptxGenJS 只能嵌位图。栅格（JPEG）保留为 WPS / 旧版 PowerPoint 的兜底，SVG 以 `<asvg:svgBlip>` 扩展挂到同一个 `<a:blip>` 上 —— 与 PowerPoint 自身存放 SVG 图片的方式一致；媒体文件按**内容哈希**配对（栅格与矢量是同一张图） |

设置项 `slideTransition`（默认 `morph`）在创建页选择。

### 9.2 两道体检

| 体检 | 做什么 | 代价 |
| --- | --- | --- |
| **AI 质检修复**（逐页） | `slide-qa.js` 审每页的标题长度、要点条数、占位文本、重复论点、正文是否超出密度上限；只把被点名的页发回模型重写 | 1 次调用 |
| **叙事体检**（整份） | `narrative-critic.js`：先让模型写出这份演示**要证明什么**（论点、叙事主线、缺口），再逐页对照检查清单判断 —— 论点是否回收、叙事主线是否完整、每页是否支撑上一页、同一论点是否重复、证据与论断是否跳跃。点名的页可进入既有修复回路 | 2 次调用（小模型） |
| **视觉体检**（看图） | `visual-critic.js`：用**导出用的那套渲染代码**把每页渲染成 JPEG（约 41 KB / 页），连同文字提示一起发给**支持视觉的**聊天模型，检查文字溢出、留白失衡、层级与比例、相邻页重复、图表标签可读性 | 渲染 + 1 次多模态调用 |

叙事体检与视觉体检是可选按钮（编辑器工具栏），不进入自动流程；模型不支持视觉时接口会报错，功能如实提示而不是静默跳过。

## 10. 设置项

| 字段 | 默认 | 说明 |
| --- | --- | --- |
| apiEndpoint | https://api.minimax.chat/v1/text/chatcompletion_v2 | 文本生成端点 |
| modelName | MiniMax-Text-01 | 文本模型 |
| apiKey | （空，加密） | 文本模型密钥 |
| temperature | 0.7 | 采样温度 |
| maxTokens | 4000 | 最大 token，界面可设范围 1000–32000 |
| reasoningEffort | none | 思考强度：`none` / `minimal` / `low` / `medium` / `high` / `default`（不指定） |
| outputPath | ./output | 默认输出目录 |
| contentDirection | auto | 内容方向 |
| contentDensity | standard | 内容密度：`concise` / `standard` / `text-heavy`，决定每页承载多少文字 |
| outputLanguage | auto | 内容语言：`auto` / `zh` / `en` |
| templateId | （空） | 最近套用的场景模板 ID |
| imageProvider | local | `local` / `cloud` |
| imageConfigMode | shared | `shared` / `independent` |
| imageApiEndpoint | https://api.minimax.chat/v1/image_generation | 独立生图端点 |
| imageApiKey | （空，加密） | 独立生图密钥 |
| imageModel | （空，云端必填） | 图像模型 |
| customThemePrimary | （空） | 品牌主色 |
| customThemePalette | `{}` | 品牌主题调色板覆盖（secondary / bg / text / accent / font / numFont） |

## 11. 安全模型

- `contextIsolation: true`、`nodeIntegration: false`、隐藏渲染窗口 `sandbox: true`
- `csp.js` 注入 Content-Security-Policy
- 隐藏窗口禁止新开窗口与外部导航；导出页只允许加载自身文件
- API Key 仅存 `userData/settings.json`（`safeStorage` 加密），不写入日志、不进入 `Up/`
- IPC 全部在主进程校验参数；参考资料解析无外网访问

## 12. 运行保障与发布工程

- **单实例**：`app.requestSingleInstanceLock()`，二次启动时聚焦 / 恢复已有窗口
- **窗口状态**：`window-state.js` 将位置、大小、最大化标记写入 `userData/window-state.json`；启动时按当前显示器 `workArea` 校正，离线屏幕自动居中、越界窗口拉回可见区域
- **文件日志**：`logger.js` 写入 `userData/logs/main.log`，超过 2MB 轮转为 `main.log.old`；记录启动、加载失败、自动更新与未捕获异常，不记录密钥与请求体
- **自动更新**：`updater.js` 懒加载 `electron-updater`，仅在 `app.isPackaged` 且未设置 `CREATEPPT_DISABLE_UPDATER=1` 时启用；事件与检查失败降级为日志；下载完成后弹窗询问是否重启安装；`build.publish` 指向 GitHub Releases `fogyisland/createPPT`
- **启动画面**：`main.js` 在启动时创建无边框透明置顶 Splash 窗口加载 `src/splash.html`，主窗口 `ready-to-show` 且 Splash 至少展示 `SPLASH_MIN_MS = 1100ms` 后关闭 Splash 并显示主窗口；Splash 或主界面加载失败均有兜底，不阻塞启动
- **打包配置**：Windows x64 同时产出 NSIS 安装包与 Portable 绿色单文件 exe（均内嵌 Electron 运行时）；macOS dmg + zip（`public.app-category.productivity`）；Linux AppImage + deb（`Office`）；macOS / Linux 未提供 `.icns`，沿用 `build/icon.png` 自动转换
- **绿色部署包**：`python scripts/copy-to-up.py` 生成 `Up/` 运行包及 `Up/run.cmd` / `Up/run.sh` 启动入口，按 `Up/node_modules` → 上级 `node_modules` → 全局 Electron 顺序解析运行时
- **草稿**：`draft-store.js` 将编辑状态（大纲、配图、主题、语言、方向等）原子写入 `userData/draft.json`，超过上限时丢弃配图后拒绝保存

## 13. 参考资料

- 支持 `.docx`（`docx-text.js`）、`.pptx`（`pptx-text.js`）、`.pdf`（`pdf-text.js`）、`.md` / `.markdown`（直接按纯文本读取），统一经 `zip-reader.js` / `xml-utils.js` / `document-text.js` 提取纯文本
- 单个文件上限 60MB，解析文本上限 150000 字，提示词仅注入前 12000 字
- 仅用于首次大纲生成

### 13.1 大纲导入（JSON / Markdown）

`outline-io.js` 自研解析器，不引入第三方 Markdown 库。除应用自己的导出格式外，还读常见的 Markdown deck 写法：
YAML front matter（其中的 `title:` 作为演示标题）、`---` 分页、`# 标题` 作页标题，以及 Markdown 表格
（`| a | b |`）—— 两列且数据为数字的表转成图表行（`标签|数值`），其余保留表头成为原生表格行。
分隔行 `| --- | --- |` 不会被当成内容行。

## 14. 模块清单

详见 `README.md` 的「项目结构」。新增运行期模块需位于 `src/` 或其子目录（自动进入部署包）；主进程入口与 preload 位于仓库根目录。

外部项目选型、集成接缝与已知依赖风险记录在 `docs/INTEGRATION.md`：新增第三方依赖前先读该文件的
「Node 22 裁决表」与「硬约束」两节，确认内置 Node 22（Electron 37）可用、许可宽松、不破坏离线出图与安装包体积。

### 14.1 依赖声明约束

主进程里的裸 `require()` 必须对应 `package.json` 中**已声明**的依赖。
只靠 npm 提升才用得到的传递依赖是幽灵依赖：换包管理器（pnpm 严格 node_modules、yarn PnP）
或依赖树调整即会 `MODULE_NOT_FOUND`，且报错与根因毫无关联。

`src/main/pptx-morph.js` 曾在未声明 jszip 的情况下 `require('jszip')`，而它每次 PPT 导出都会被调用；
现已显式声明，并由 `tests/dependencies.test.js` 持续守护。

新增第三方依赖前先读 `docs/INTEGRATION.md` 的「Node 22 裁决表」与「硬约束」两节。

已发布公告的传递依赖用 `package.json` 的 `overrides` 钉到修复版本（`js-yaml` / `source-map-js` / `semver` /
`image-size` / `nanoid` / `domutils`），生产依赖树的 `npm audit` 结果为 **0 条**。
全局 `nanoid` 覆盖会把 ESM-only 版本塞给 postcss，因此只对 `@excalidraw/mermaid-to-excalidraw` 生效。
跨主版本的 `domutils` 覆盖需要先清掉锁文件里的旧嵌套条目才会生效，见 `docs/INTEGRATION.md` §3.10。

## 15. 测试与质量门禁

- 单元测试：`tests/*.test.js`（vitest），源码 CommonJS、测试 ESM
- 冒烟脚本：`scripts/smoke/ui-smoke.cjs`、`editor-smoke.cjs`、`visual-smoke.cjs`、`export-smoke.cjs`
- 部署包同步：`scripts/copy-to-up.py` 先跑 `npm run lint` + `npm test` 质量门禁，再清空重建 `Up/`（运行时文件 + `dist/` 安装包 + `run.cmd` / `run.sh`）；安装包比源码旧时打印 `[warn]`，`--build` 参数可先执行 `npm run build:ppt` 重建安装包再同步
- 部署同步：`python scripts/copy-to-up.py` 先跑 `npm run lint` + `npm test`，通过后才重建 `Up/`；同时生成 `Up/run.cmd` / `Up/run.sh` 绿色启动入口（引用 Up、上级项目或全局 Electron，无需在 Up 内安装依赖）
- 安装包构建：`npm run build:ppt` → `scripts/build-installer.cjs`。构建输出目录放在**项目之外**（系统临时目录），
  产物拷回 `dist/` 后清掉临时目录。原因是构建期间落盘的几百 MB 中间文件会被本机的文件扫描器
  与云盘同步客户端立刻锁住，导致 EBUSY 失败并在仓库里留下垃圾；脚本对锁冲突自动重试。
  因此 `dist/` 是唯一允许留在仓库里的构建输出，`dist-*` 一律不入库。

## 16. 验收标准

- [x] 应用可启动，三标签切换正常，标题 / 图标正确
- [x] 19 套主题 + 品牌主色可选，对比度门槛满足
- [x] AI 生成大纲、跳过 AI 生成基础大纲
- [x] 内容方向 9 项，参考资料（docx / pptx / pdf）解析可用
- [x] 逐页编辑 + 16:9 实时预览
- [x] 单页 AI 改稿、AI 质检修复
- [x] 本地生图 / 云端 AI 生图双引擎切换
- [x] 导出 `.pptx`（含 notes）、PDF、逐页 PNG
- [x] 首页与关于页 Star 提示可打开仓库地址
- [x] 帮助页：11 节完整操作指南 + 自动目录 + 滚动高亮 + 目录跳转，编辑器内可直达对应小节
- [x] `npm run lint`、`npm test`、冒烟脚本全部通过
- [x] 大纲增删排序 / 草稿恢复 / 导入导出
- [x] 6 套行业模板、`.pptx` 主题色与字体提取、折线 / 饼图 / 原生表格、内容语言切换（中 / 英 / 自动）
- [x] 语义版式：时间线 / 分层架构 / 非对称 Bento / 漏斗金字塔，封面 3 变体与图文 bleed 破框，相邻同版式节奏告警
- [x] 启动 Splash 画面（「Booming AI PPT 生成器 · 你的最佳工作助手」）
- [x] 发布工程：单实例锁、窗口状态记忆、文件日志、打包版自动更新、Windows NSIS + Portable exe、`Up/` 绿色启动入口、macOS / Linux 打包配置
