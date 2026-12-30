---
name: ppt-design
description: 本项目的演示文稿设计规范与运行时实现映射：当需要修改大纲提示词、版式选择、主题 token、配图母题或质量检查，或需要审查生成 PPT 的内容与视觉质量时使用。覆盖内容策划、设计系统 / 19 个内置主题 + 品牌色自定义、14 个本地配图母题与跨页多样性规则、运行时 QA 清单与验证流程。
---

# PPT 设计 Skill（CreatePPT 项目内规范）

本目录是 CreatePPT 生成质量的**单一事实来源**。代码中对应的运行时实现如下，改动规则时两边必须同步：

| 规范 | 运行时实现 |
| --- | --- |
| 大纲结构、字段、字数约束 | `src/main/ai-service.js` → `buildOutlinePrompt` |
| 内容密度（每页承载多少文字） | `src/main/ppt-skill.js` → `DENSITY_RULES` / `describeDensity`；质检侧同一预算 `src/main/slide-qa.js` → `PAGE_TEXT_LIMITS` |
| 内容方向 / 使用场景（受众、语气、叙事结构、证据偏好） | `src/main/content-directions.js` → `DIRECTIONS`、`describeDirection`、`directionLine` |
| 参考资料上传解析（Word / PDF / PPT → 文本 → 提示词） | `src/main/document-text.js`、`docx-text.js`、`pptx-text.js`、`pdf-text.js`、`zip-reader.js`；提示词注入 `ai-service.js` → `buildReferenceSection` |
| 大纲 Plan 强制归一化（类型纠偏、母题校验、页数/字数上限） | `src/main/outline-schema.js` → `normalizeOutlinePlan`（`generateContent` 与 `repairContent` 共用） |
| 主题推荐提示词 | `src/main/ai-service.js` → `buildThemePrompt` + `src/main/theme-guide.js` |
| 章节 / 数值 / 图表 / 步骤 / 对比解析 | `src/main/slide-content.js` |
| 版式选择与渲染 | `src/main/slide-layouts.js`、`src/main/slide-layouts-extra.js`、`src/main/slide-kit.js` |
| 主题 token 与品牌色 | `src/main/themes.js`（`THEMES`、`createCustomTheme`、`resolveTheme`） |
| 本地配图（SVG → Chromium 截图） | `src/main/visual-art.js`、`src/main/visual-renderer.js` |
| 生成前质量检查 | `src/main/slide-qa.js` → `auditOutline`（结果并入 `ppt-builder` 的 `warnings`） |
| 叙事体检（deck 级论点与主线） | `src/main/narrative-critic.js` → `buildCommitmentPrompt` / `buildCritiquePrompt`；接口 `critique-outline`，UI「叙事体检」 |
| 视觉体检（渲染出来的幻灯片交给视觉模型） | `src/main/visual-critic.js`；渲染用 `export-service.captureSlides`（与导出同一套代码）；接口 `critique-visuals`，UI「视觉体检」；聊天请求需支持 `image_url` 多模态 |
| 质检修复回路（只重写被指出问题的页面） | `src/main/ai-service.js` → `repairContent`，UI 入口「AI 质检修复」 |
| 单页 AI 改稿（局部 Diff） | `src/main/ai-service.js` → `revisePage`（`normalizePage` 校验），UI 每页「AI 改写」 |
| 语义版式与信息图模板目录 | `src/main/diagram-engine.js` → `describeDiagramKinds()`；信息图模板目录 `src/main/infographic-catalog.js` → `describeInfographicTemplates()`，渲染 `src/main/infographic-adapter.js` |
| 16:9 所见即所得实时预览 | `src/main/slide-preview.js` → `buildPreviewModel`，`src/preview-render.js` 按同一描述符绘制 |
| 讲者备注 | `src/main/slide-content.js` → `buildFallbackNotes`，`src/main/ppt-builder.js` → `attachNotes` |

> 这些 skill **没有内嵌**进大模型服务：`ai-service.js` 的提示词已经把本规范中与模型相关的部分（字段结构、行动标题、字数上限、`notes`、`visual` 母题目录、主题气质）以文本形式注入；其余规则（版式选择、字号自适应、对比度、QA）由本地确定性代码执行。

## 何时使用

- 修改大纲提示词、版式、主题或配图母题时：先读本文件与对应 reference，再改代码与测试。
- 审查一份生成结果时：按 `references/qa-checklist.md` 逐项核对。
- 新增主题 / 母题时：同步更新 `references/design-system.md` / `references/motifs.md` 与提示词。
- 规划无生图视觉体系（Bento / 瑞士极简 / 咨询风 / 暗黑科技四种风格、版式节奏交替、无框化、图标与在线图库策略）时：先读 `../ppt-design-architect/SKILL.md` 及其 references。

## 工作流（每次改动）

1. **内容层**：确认 `buildOutlinePrompt` 仍按「内容方向」（`contentDirection`，默认 `auto` 自动判断，另有经营决策汇报 / 工作复盘 / 教学培训 / 商业路演 / 产品发布 / 学术答辩 / 项目立项 / 品牌宣讲）注入受众、语气、叙事结构、证据偏好与禁忌（`describeDirection`），`repairContent` / `revisePage` 通过 `directionLine` 保持同一方向；**并按「内容密度」（`contentDensity`，默认 `standard`，另有 `concise` / `text-heavy`）注入每页要点条数、每条字数与整页总字数上限**（`describeDensity`，三档预算 120 / 200 / 320 字，与 `slide-qa.js` 的 `PAGE_TEXT_LIMITS` 必须一致 —— 改了预算要同步两边，否则模型按旧预算写、质检按新预算报警）；并仍要求演示文稿理论框架「开头—主体—结尾」（封面 + 目录 → 必须有「节」结构：≥5 页至少 1 个章节页并按正文页数递增，章节页与内容页按「为什么 → 是什么 → 怎么做 → 会怎样」推进 → 最后一页总结与行动页，程序自动追加标题为「Thanks」的结尾页收尾）、行动式标题、章节结构、每页 `summary` 内容主旨（18–42 字，不复述标题）、内容页要点 3–5 条（14–36 字，含事实/机制/动作）、`数值|说明`、`类别|数值`、`第一步…`/`Step 1`、`对象：说明`、单条金句、每页 `notes` 40–90 字、每页 `visual`。标题下方的主旨框由 `slide-kit.addHeader` 统一绘制，无 `summary` 时退回原分隔线。
2. **结构层**：检查 `parseMetric / parseChartSeries / parseSteps / parseCompare / isSectionTitle` 与 `selectContentLayout` 的顺序：
   `section（章节页）→ stats → chart/line/pie/funnel → table → steps → timeline_horizontal → layer_stack → bento_asymmetric → compare → image（有配图）→ statement → cards → bullets`。结构化数据页（指标 / 图表 / 表格 / 流程 / 对比 / 语义版式）与章节页永远保留数据版式，即使已有配图也不被 `image` 覆盖；`supportsImageLayout(page, items)` 判断该页是否会真正使用配图（仅 `statement / cards / bullets` 与封面为 true），`buildPreviewModel` 输出 `imageSupported`，批量生成、单页重绘与「补齐缺图」据此跳过数据页。语义版式渲染在 `slide-layouts-semantic.js`（时间轴 / 分层架构 / 非对称 Bento / 漏斗金字塔），封面有 `split / bleed / band` 三变体（标题哈希确定性选取，有配图强制 `split`），`image` 无 summary 时走 `bleed` 破框 + 半透明大序号。
   **信息图模板目录**：`infographic-catalog.js` 列出 **21 个实测可渲染**的 `@antv/infographic` 模板，按 4 个家族分组并给出各自的数据键与条目字段（`sequence`→`sequences` / `list`→`lists` / `chart`→`values` / `compare`→`compares`；二分与左右对比还需嵌套 `children`）。模板清单进入大纲提示词（`ppt-skill.compactDiagramList`），提示词因此 +1225 字符。**已安装版本有 2 个家族不可用**：`hierarchy`（SSR 循环依赖，报 `mindmap is not a function`）与 `relation`（布局不收敛，SSR 超时），故不向模型播报；`quadrant-*` 三个模板已被上游标记废弃，改用 `compare-quadrant-*`。改动模板清单必须同步 `tests/infographic-catalog.test.js`（逐个渲染校验，升级 `@antv/infographic` 后跑 `RUN_FULL_INFOGRAPHIC_SWEEP=1` 复核全量）。
3. **视觉层**：所有颜色来自 `theme` token（不允许在版式里硬编码色值）；标题/正文左对齐，卡片统一字号；`estimateTextHeight` / `fitFontSize` 防止溢出（`minSize` 不低于 11pt，超限应触发精简重写而不是无限缩字）。**换行估算按真实规则走**：拉丁单词整词换行、CJK 任意断行，并计入粗体（×1.05）与字距 —— 早先"总宽度÷框宽"的做法等于假设完美装填，会**低估**中英混排窄栏的行数。改估算规则时须同步 `tests/text-metrics.test.js`。微排版：要点优先「加粗短前缀 + 说明」拆解，大标题收紧字距（`charSpacing`）、正文行高 1.5–1.6；数字使用 `theme.numFont` 并在预览端应用 `font-variant-numeric: tabular-nums`；相邻两页避免同版式、高密度页后穿插低密度页（规则来源见 `../ppt-design-architect/references/layout-rhythm.md`，落地前需补 `auditOutline` 校验与测试）。
4. **配图层**：设置页「配图方式」提供「本地生图 / 基于云端 AI 生图」开关（`imageProvider: 'local' | 'cloud'`，默认 `local`）。本地生图不调用任何生图 API：母题由大纲 `visual` 指定（与上一页重复时自动换一个），缺失时按「页面关键词 → 主题关键词 → 确定性哈希」三级回退，且始终避免与上一页重复；封面与内容页共用 1000×1200（5:6）竖版画布；所有插画框（封面右栏、图文分栏、破框满出血、预览图窗）统一为 5:6，导出不再二次裁切画面。**跨页多样性是硬规则**：① **整套渲染家族锁定**（`resolveDeckStyles` → IPC `resolve-deck-styles`）：微软 Copilot 模板规范与主流 deck 生成器都要求"一套 PPT 一个视觉语言"，因此自动模式先按主题 / 方向解析出 primary + accent 两种风格并按页序分配（用户手动指定风格或 combo 时一律尊重用户）；② 风格抽取用 seeded PRNG（不得再用 `(index + hash) % pool.length`，FNV 低位雪崩弱会让整份 PPT 锁死同一个风格），并通过 `previousStyle` 排除与上一页相同的风格；③ 构图由 `selectComposition` 在 `center / left / right / bottom` 四种版式中按页序轮转（相邻页不共用同一版式），主体随之缩放平移；④ **图内不重复正文文字**：专业 deck 规范（Fudan PPT skill / ppt-master `text_policy: none` / 微软"不要把文字放进生成图像"）一致要求生成图不重复幻灯片文案，因此原先的"要点文字芯片"改为 `extractStructure` + `drawStructureLayer`——页面里的数字序列画成柱状 / 条形，步骤列表画成递进路径块，其余画成克制弧线，**只取结构与数值，不取标签文字**（`flow` 母题的卡片文字同样移除）；⑤ 页面角色（`role`）区分构图：`cover` / `toc` 走"海报式氛围构图"（主体缩小下沉、上方留白），内容页走"主体构图"；⑥ 图标徽章位置与形状（圆 / 圆角方）随版式变化，不再每页左上角都是同一个圆；⑦ 英文关键词按词边界匹配（`visual-icons.countKeyword`），`ai` 不再命中 `email / detail`；⑧ `horizon` 母题新增天际线变体，封面不再永远是球。⑨ **插画文字必须与幻灯片显示的文字一致**：封面页显示的是演示标题 `content.title`（不是大纲第 1 页的 `outline[0].title`），渲染层用 `illustrationPage()` 把封面的插画页标题替换为演示标题；云端生图的 prompt 同样使用该标题，避免出现「标题页标题和绘制结果不一致」。`renderer.js` 为每张配图记录 `generatedImageMeta`（`motif / style / provider / variant / key`）：页面文案或主题变化后通过 `imageContentKey` 指纹把配图标记为「已过期」（`#image-stale-N`），切换主题时本地配图自动按新配色重绘、云端配图提示过期；编辑器提供「补齐缺图」（`#fillImagesBtn`）只生成缺失页；**目录页判定必须与主进程一致**（标题命中 `目录 / 议程 / Contents / Agenda`），渲染层不得写死 `index === 1`（内置 Skill 不强制目录页，写死会静默吞掉第 2 页的配图）。**本地插画种子必须包含 `visual-art.pageFingerprint`（标题 + 内容主旨 + 全部要点）与重绘变体 `variant`**：改稿 / AI 改写后重新生成必然换图，重复点击「生成配图」每轮 `imageRunVariant` +1 也会换新构图，单页「重绘配图」沿用并 +1，切换主题时沿用原变体（只换配色不换构图）。云端 AI 生图只允许调用 OpenAI `images/generations` 类端点，绝不回落对话接口；图像模型必填（不沿用对话模型）；prompt 由 `src/image-prompt.js` 的 `buildCloudImagePrompt` 生成（标题 + 主旨 + 最多 3 条要点 + 配色 + 统一风格锚点 + 「主体完全居中、上下各留 18% 安全区」的 5:6 裁切约束）；请求体按竖版 `size: 1024x1536` → `aspect_ratio: 2:3` → `n` → 最小体逐级降级并缓存网关接受的形态，429 / 5xx / 网络错误按指数退避重试 3 次，整批并发 3 路（同一 `requestId` 追踪全部控制器以便取消）；首张配图遇到配置类错误（400 / 401 / 网络不可达）立即中止整批生成，错误信息提取网关 `error.message` 并提示改用本地生图。云端返回的 https URL 由 `image-localizer.js` 用 Electron `nativeImage` 下载、先按 5:6 居中裁切（`cropRectToAspect`）、最长边缩到 1024 并转成 JPEG q88 本地 data URL 后入库，URL 失效不影响草稿与导出。
5. **QA 层**：`auditOutline` 的警告不得让正常示例 deck 出现误报；新增规则必须同时补 `tests/slide-qa.test.js`。警告可通过编辑器「AI 质检修复」（`repairContent` → IPC `repair-content`）只重写被点名的页面，修复后再次质检，剩余警告继续展示给用户。
6. **模型输出**：所有模型 JSON 必须经 `normalizeOutlinePlan`（`outline-schema.js`）归一化成严格 Plan 后再进入渲染与质检；禁止把未校验的模型输出直接写入 PPT。`json-repair.js` 先修复缺逗号、裸换行、尾逗号等畸形 JSON；输出被 token 上限截断时保留已完整的页对象，并对截断/不完整结果自动用更大输出预算重试一次（`generateContent`）。
7. **预览与改稿层**：16:9 实时预览与导出共用同一套 `selectContentLayout` / `parse*` / `resolveTheme`（由主进程 `buildPreviewModel` 生成描述符），渲染层 `preview-render.js` 不允许另写版式判断；新增或调整版式时必须同步预览绘制。单页改稿 `revisePage` 只发送当前页与用户指令，返回经 `normalizePage` 归一化后仅替换 `outline[index]`，并清空该页配图。
8. **验证**：`npm run lint` + `npm test` 全绿；用 Electron 实际出图目检（`D:\Temp\opencode\smoke-visual.cjs` 可复用）；同步部署包 `python scripts/copy-to-up.py`（自带 lint + test 门禁）。

## 硬性红线

- 不编造数据：图表 / 数值 / 时间线只允许取自大纲 `items` 原文，解析失败就退回普通版式。
- 不引入 Playwright / Puppeteer / sharp 等重依赖；配图复用 Electron 自带 Chromium 离屏 `capturePage()`，输出 JPEG（q92，约 150KB/页）。
- 本地生图（`render-visual`）不依赖生图 API 或图像模型配置；云端 AI 生图只作为可选开关（`imageProvider: 'cloud'`），且必须走 OpenAI `images/generations` 兼容端点。
- 不把自定义主题加入 `THEMES`（测试断言内置主题为 19 个），自定义走 `createCustomTheme(hex)`；所有派生色必须通过 `ensureContrast` / `pickOnColor`，保持对比度门槛：`muted ≥ 4.5`、`primaryText ≥ 3.0`、`onPrimary ≥ 3.5`、`accentOnPrimary ≥ 2.1`、`accentOnLight ≥ 2.4`。
- 每个函数 ≤ 50 行、禁止空 `catch`、禁止省略号占位。

## References

- `references/content-guide.md`：大纲字段、写作约束、解析规则与备注生成。
- `references/design-system.md`：主题 token、19 个内置主题气质、品牌色自定义与对比度门槛。
- `references/motifs.md`：14 个配图母题的语义、关键词、渲染、选择算法，以及整套渲染家族、构图方案与结构层（图内不重复正文文字）规则。
- **配图引擎的当前边界（改代码前先确认是否仍在边界内）**：① 数据页（指标 / 图表 / 表格 / 流程 / 对比 / 时间线 / 分层 / 漏斗 / 多维要点 / 章节页）永远不配图、不被 `image` 版式覆盖，若要放开必须新增"角落 / 留白区浅层叠加"版式而不是覆盖数据；② 插画只表达结构与数值，不表达正文文字，同一母题在不同页仍可能相似，差异来自构图版式与数值结构；③ 封面 / 目录 / 章节页的母题由 PPT 主题推导，随整套主题变化而非随该页一句话变化；④ 自动风格是"家族"（primary + accent）而非逐页随机，手工混搭需显式选 `combo:`；⑤ 云端生图不参与本地引擎的母题 / 构图 / 家族规则。
- `references/qa-checklist.md`：`auditOutline` 规则、版式溢出检查与人工目检清单。
- `../ppt-design-architect/SKILL.md`：无生图视觉规划规范（四套风格 Token、版式槽位库、微排版与 JSON DSL）。
- `../ppt-design-architect/references/styles.md`：Bento Grid / Swiss Style / Executive Consulting / Dark Tech Keynote 完整配色与 CSS 规范。
- `../ppt-design-architect/references/layout-rhythm.md`：版式节奏交替、无框化、语义版式、微排版与封面/章节页海报级变体。
- `../ppt-design-architect/references/visual-assets.md`：Iconify 同风格离线图标子集、可选在线图库（Unsplash / Pexels）、受约束 SVG 信息图、背景纹理与双色调滤镜。
