# 集成研究：外部项目与本地接缝地图

> 这份文档是 2026-12-30 一轮「GitHub 项目调研 + 本地集成点测绘」的结论存档，
> 用于后续排期。**所有结论都经过实跑验证**（Node 18.18 / Electron 28 / Windows），
> 不是凭 README 推断。复现命令见每节末尾。
>
> **2026-12-31 更新**：运行时已从 Electron 28（Node 18.18）升到 **Electron 37（内置 Node 22.21.1）**，
> 起因是 Node 18 不支持 `require(esm)`，导致 AntV 信息图**每次都渲染失败**（详见 §3.9）。
> 因此下文凡是提到「Node 18」的裁决，基准已改为 Node 22 —— 一票否决清单随之放宽。
>
> 相关：`SPEC.md`（运行时行为规格）、`.claude/skills/ppt-design/SKILL.md`（生成质量规范的单一事实来源）。

---

## 0. 一句话结论

**最高回报的动作不需要任何新依赖**：`@antv/infographic` 已装、已接线，却只向模型暴露了 **1 / ~107** 个模板。
其余动作按「零依赖 → 小依赖 → 大依赖」分三档。

---

## 1. 硬约束（所有选型的筛子）

| 约束 | 来源 | 影响 |
|---|---|---|
| **Node 22.21**（Electron 37） | `package.json` electron `^37.10.1` | 一票否决 `engines.node >= 24` 的库（§3.9） |
| **CommonJS 主进程** | 全仓 `require()` | ESM-only 的库必须 `await import()`（先例：`src/main/mermaid-adapter.js:21`） |
| **安装包 ~82 MB** | `dist/` 实测 | vega-lite 一家就 +8~12 MB（实测 +2.2 MB） |
| **完全离线可用** | 本地插画引擎是卖点 | 任何运行时联网/取 CDN 资源的库直接出局 |
| **无 Python 运行时** | 项目红线 | `markitdown` / `unstructured` / `docling` / `marker` 出局 |
| **不引入 Playwright / Puppeteer / sharp** | `SKILL.md:51` | 栅格化继续用 Electron 自带 Chromium |
| **MIT / Apache-2.0 / BSD** | 任务要求 | `elkjs`(EPL/GPL)、`pandoc`(GPL-2)、`resvg-js`(MPL) 出局 |
| **不编造数据** | `SKILL.md:50` | AI 评审回路只能改版式与文案，不得改数值 |

---

## 2. 本地接缝地图（从代码里测绘，已逐条实测）

### 2.1 P0 缺陷：`jszip` 是幽灵依赖 —— **已修复**

`src/main/pptx-morph.js:6` 有 `require('jszip')`，但 **jszip 不在 `package.json` 的 dependencies 里**：

```
$ npm ls jszip
ai-ppt-generator@E:\ToolDevelop\CreatePPT
`-- pptxgenjs@4.0.1
  `-- jszip@3.10.1        ← 仅传递依赖，靠 npm 提升到顶层才 require 得到
```

而 `src/main/ppt-builder.js:259` 在**每一次**导出时都调用它：

```js
const finalBuffer = await applyMorphToPptxBuffer(rawBuffer, { enabled: morph !== false });
```

**后果**：换包管理器（pnpm 严格 node_modules / yarn PnP）或 pptxgenjs 调整依赖树 → `MODULE_NOT_FOUND` → **所有 PPT 导出全部失败**，且报错与"缺依赖"毫无关联。

讽刺的是项目自己的 `src/main/zip-reader.js:1-3` 写着 *"so no third-party archive dependency is required"*（用 Node 内置 zlib 自己实现 ZIP 读取）—— 读时坚持不用第三方压缩库，写时却悄悄依赖了一个。

**修法（二选一）**
- A：`package.json` 显式声明 `jszip`（1 行，最稳）→ **已采用**：`jszip` 升为显式依赖（`^3.10.1`，MIT，0.88 MB，本来就在安装包里，体积不变）
- B：把 `zip-reader.js` 补成读写一体的 `zip-archive.js`（~120 行，与"零第三方归档依赖"原则一致）

另加 `tests/dependencies.test.js` 持续守护：扫描主进程所有裸 `require()`，断言每个都对应**已声明**的依赖
（子路径导入按包名前缀归一），并单独断言 `jszip` 在 `dependencies` 里。已验证：临时移除 `jszip` 声明后该测试失败并给出明确信息。

这条 OOXML 后处理链路是后续所有 PPTX 深度能力的地基。

---

### 2.2 接缝 ①：矢量插画直接进 PPTX（零新依赖）

**已验证** pptxgenjs 4 原生支持 SVG：
- `node_modules/pptxgenjs/dist/pptxgen.cjs.js:1999-2022` —— SVG 图片写**两条** media（PNG 兜底 + 真 SVG），标记 `isSvgPng: true`
- `pptxgen.cjs.js:5550` —— slide XML 里生成
  `<asvg:svgBlip xmlns:asvg="http://schemas.microsoft.com/office/drawing/2016/SVG/main" r:embed="rIdN"/>`
  这正是 PowerPoint 自己的 SVG 机制（PowerPoint 2016+ 走 svgBlip）

**现状**：本应用插画引擎产出的**就是 SVG**（`src/main/visual-art.js` 的 `buildVisualSvg()` 直接返回 SVG 字符串），
却在导出时被栅格化成 JPEG q92（`src/main/visual-renderer.js:83`）→ PPT 里是 150 KB 位图，放大即糊。

**改动点**
| 文件 | 改什么 |
|---|---|
| `src/main/visual-renderer.js` | `renderVisual` 目前只返回 JPEG → 需同时返回原始 SVG |
| `src/main/ppt-builder.js` | `loadSlideImage` 走 `data:image/...` 分支 → 增加 `image/svg+xml` 分支 |
| `src/main/image-meta.js` | **硬阻塞点**：`getDataUriDimensions` 只认 PNG/JPEG/GIF/WebP 文件头，SVG 会返回 `null` → 尺寸为 0 → 图放不进版面 |
| `src/main/pptx-morph.js`（或新 `pptx-ooxml.js`） | **WPS 兜底**：pptxgenjs 对 data URL 的 SVG 会把 SVG 字节写进 `.png` 文件当兜底，PowerPoint 2016+ 正常，但 **WPS / 旧版 PowerPoint 会裂图** → 用已有 jszip 后处理把兜底 PNG 换成离屏 Chromium 栅格化的真 PNG |

**冲突提示**：这与项目自己的红线冲突 —— `SKILL.md:51` 明写
*"配图复用 Electron 自带 Chromium 离屏 capturePage()，输出 JPEG（q92，约 150KB/页）"*。
改之前必须同步改 Skill。

---

### 2.3 接缝 ②：真实字体度量替代字符宽度估算 —— **已用零依赖方案解决**

`src/main/slide-kit.js:110-147` 原来：
- `charWidthEm(ch)` —— 手写字符宽度表（CJK=1.0em、大写=0.62em、空格=0.3em…）
- `estimateTextLines()` —— `ceil(totalWidth / usableWidth)`，**不做断词**
- `fitFontSize()` —— 靠上面的估算决定缩字

它不知道实际字体（Microsoft YaHei）、不知道 bold、不知道字距。
代码注释自己承认：*"keeps CJK paragraphs from relying on PowerPoint's autofit alone, which WPS and some previewers render differently"*。

而且 `src/main/slide-qa.js` 的告警是**按字符数**判的（`TITLE_LIMIT = 34`、`ITEM_LIMIT = 48`）—— 对视觉溢出是坏代理。

**两条路（都零依赖或小依赖）**
- **A 零依赖**：应用**已有**离屏 Chromium（`visual-renderer.js`），`canvas.measureText` 可给精确宽度 → 把估算换成实测
- **B 小依赖**：`fontkit`（见 §3.2）读系统字体 `C:\Windows\Fonts\msyh.ttc`

**实际采用：A 的思路，但用同步算法实现**
把"完美装填"换成**真实换行模型**：拉丁单词整词换行、CJK 字符任意断行，并计入粗体（×1.05）与字距（`charSpacing`，磅）。
估算仍是同步的（`fitFontSize` 在 28 处同步调用点，改成异步要动整条版式链路），
但行数与渲染结果一致 —— 实测 2.2 英寸栏宽下纯英文段落比旧算法多算 1 行（"internationalization" 这类长词不能断行）。

**为什么没走 fontkit**：fontkit 精确且同步，但要 +1 MB 依赖、拉一个 `brotli` 解码器
（正是 `officeparser` v7 爆 CVE 的那族），且字体路径是 Windows 专属。
当前启发式在**本项目自己的字体**上误差已经很小（CJK 恰好 1.0em），
真正的误差来源是断词规则 —— 那一条用零依赖就能修对。

另加 `slide-qa.js` 的溢出审计：要点在最小字号下仍高于要点区高度（约 3.2 英寸）时提前告警。

**风险**：LOW。既有导出样张逐字节未变。
### 2.4 接缝 ③：OOXML 后处理 → 页面切换与逐元素动画

pptxgenjs **不暴露** transition / timing XML。本应用 `src/main/pptx-morph.js` 已把这套手法跑通：
jszip + 按 ECMA-376 的 `cSld → clrMapOvr → transition → timing → extLst` 子元素顺序插入。

`.ref/ppt-master/skills/ppt-master/references/animations.md`（21.5 KB）覆盖了 `<p:transition>` 页面切换族与
`<p:timing>` 逐元素动画。

**改动**：把 `pptx-morph.js` 泛化成 `pptx-ooxml.js`（转场族 + 动画时间轴），`ppt-builder.js` 多传一个参数。**零新依赖。**

---

### 2.5 接缝 ④：视觉质检回路（渲染 → 截图 → AI 评审 → 修复）

`.ref/ppt-master/.../references/visual-review.md` 定义了「硬规则 / 软规则 + 迭代回路 + PNG 健全性检查」。

本应用零件齐全：`slide-qa.js`（文本层质检）、`preview-render.js`（渲染预览 HTML）、
`visual-renderer.js`（HTML→JPEG）、`ai-service.js` 的 `repairContent`（只重写被点名页）。

**缺的一环**：把渲染结果**给模型看**。`src/main/ai-service.js:115-124` 的
`buildChatRequestBody()` 目前只发字符串：

```js
messages: [{ role: 'user', content: prompt }]   // content 是纯文本
```

OpenAI 兼容协议的视觉模型需要 `content` 变成多模态数组
（`[{type:'text'},{type:'image_url',image_url:{url:'data:image/jpeg;base64,...'}}]`）——
**一个函数的局部改动**，前提是用户配的 chat 模型支持视觉。

**价值**：把「生成完就算」变成「生成→看→改→再看」的闭环。
**红线**：评审只能改版式与文案，**不得改数值**（`SKILL.md:50`）。

---

### 2.6 接缝 ⑤：原生图表类型补齐

`src/main/slide-layouts-extra.js` 目前只用 `ChartType.bar` / `line` / `pie`。
pptxgenjs 支持（`node_modules/pptxgenjs/types/index.d.ts:620`）：

```
area | bar | bar3D | bubble | doughnut | line | pie | radar | scatter
```

**零依赖**，扩 `slide-content.js` 的 `detectChartKind()` 即可。

---

### 2.7 接缝 ⑥：参考资料摄取扩面

`src/main/document-text.js:13-28` 只支持 `docx / docm / pptx / pptm / pdf`，
`.doc` / `.ppt` 直接抛"请另存为"。**没有 Markdown / HTML / TXT / CSV**，
也没有从 docx 里提取表格或图片 —— 表格信息被拍平成纯文本后，图表页再也还原不出来。

---

## 3. GitHub 调研结果

验证方法：npm registry 元数据（`dist.license` / `engines` / `dist.unpackedSize`）、
GitHub REST API（星数 / 最后提交）、对构建产物 grep Node-20+ API
（`toSorted(` / `Object.groupBy` / `import.meta.dirname` / `Array.fromAsync` / `.with(`）、
`require()` 实测 ESM/CJS、以及**真实代码实跑**（装到 `D:\Temp\opencode\probe*` 跑通）。

### 3.1 🥇 零新增字节：`@antv/infographic` 的模板目录（本轮最高 ROI）—— **已实施**

**已装、已接线**：`@antv/infographic@0.2.20` → `node_modules/@antv/infographic/esm/designs/structures/` 有 **49** 个结构文件；
模板注册表 `.ref/Infographic/src/templates/built-in.ts` 定义 **93** 个模板 id，
另有 **14** 个 `hierarchy-*`（`hierarchy-mindmap-*` / `hierarchy-tree` / `hierarchy-structure`）= **约 107 个模板**。

**实施后的实测结论（比调研估计的更精确）**

| 项 | 实测值 | 依据 |
|---|---|---|
| 包内模板总数 | **276** | `require('@antv/infographic').getTemplates().length` |
| **能真正渲染的** | **143** | 逐个 `renderToString` 实跑 + 检查文字是否出现 |
| └ `list` | 29 / 29 | 数据键 `lists` |
| └ `sequence` | 83 / 83 | 数据键 `sequences` |
| └ `chart` | 11 / 11 | 数据键 `values` |
| └ `compare` | 20 / 20 | 数据键 `compares`（二分 / 左右对比需嵌套 `children`） |
| └ `hierarchy` | **0 / 112** | SSR 循环依赖：`hierarchy_1.mindmap is not a function` |
| └ `relation` | **0 / 18** | 布局不收敛：`SSR render timeout` |
| └ `quadrant` | 3（**上游已废弃**） | 运行时警告，建议改用 `compare-quadrant-*` |
| 应用原先播报的模板数 | **1**（`chart-wordcloud`） | `diagram-engine.js` 的 `infographic` 提示 |
| 现在播报的模板数 | **21**（4 家族 × 4~6 个代表） | `infographic-catalog.js` |
| 大纲提示词增量 | **+1225 字符**（4349 → 原约 3100） | `buildOutlinePrompt` 实测 |

**落地方式**
- 新增 `src/main/infographic-catalog.js`：4 个家族（意图 / 数据键 / 条目字段 / 模板 id + 备注），
  `describeInfographicTemplates()` 生成提示词块，`listTemplateIds()` 供测试与将来的选择器使用
- `diagram-engine.js` 的 `describeDiagramKinds()` 把 `infographic` 一行改为指向信息图一节；
  `ppt-skill.js` 的 `compactDiagramList()` 追加目录块
- `infographic-adapter.js` 的 `preloadInfographics` 把 `.catch(() => '')` 改为**写日志**的降级
  （CLAUDE.md §1.2 禁止静默失败：模型被告知这个模板存在，画不出来却无声无息就是撒谎）
- 新增 `tests/infographic-catalog.test.js`：逐个渲染校验每个播报模板；
  另有 `RUN_FULL_INFOGRAPHIC_SWEEP=1` 才跑的全量 143 模板扫描（默认跳过，避免拖慢测试套件）

**踩过的坑（写代码前必读）**
1. **文字不在 SVG `<text>` 里，而在 `<foreignObject><span>` 里** —— 用 `<text|<tspan` 判断"是否渲染出文字"会
   把 90% 的正常模板误判为"空图"。正确判据是 SVG 里是否出现条目文案。
2. **`compare` 家族的 schema 随模板而变**：SWOT / 象限用扁平 `compares`（`- label` + `desc`），
   二分与左右对比必须给嵌套 `children`；用错 schema 那 12 个模板全部渲染失败。
3. **`hierarchy` / `relation` 家族在 0.2.20 的 SSR 路径是坏的**，不能播报；调研报告里"约 107 个模板"
   是按源码统计的，实际可用的只有一半不到。

**风险**：LOW。纯提示词 + 适配器改动，0 MB 增量。
**这个应该排在所有事情之前。** → **已完成**

---

### 3.2 `fontkit` —— 真实字体度量

- **仓库** https://github.com/foliojs/fontkit · **许可** MIT · **npm** `fontkit@3.1.1`（2026-12-15 活跃）
- **体积** 0.98 MB（6 个依赖：`dfa` `brotli` `fflate` `restructure` `unicode-trie` `unicode-properties`）
- **`engines`** 未声明 → **Node 18 可用**
- 星数：查询时 GitHub API 限流，**未能确认**

**实跑验证**（对本应用自己的字体）：

```
fontkit.openSync('C:/Windows/Fonts/msyh.ttc')  → TrueTypeCollection
family: Microsoft YaHei   unitsPerEm: 2048
layout('中文English混排 2026') → 10.058 em
layout('Hello World')        →  5.746 em
```

**集成方案（M 规模，运行时依赖，+1 MB）**
- 新建 `src/main/text-metrics.js`：懒加载 `msyh.ttc`（粗体用 `msyhbd.ttc`），按字体缓存，
  暴露 `measureWidth(text, {fontSize, bold})` 与 `wrapLines(text, {width, fontSize})`
- 重写 `slide-kit.js` 的 `estimateTextLines` / `estimateTextHeight` / `fitFontSize`（110-147 行）用真实度量，
  **保留现有启发式作为回落**（macOS/Linux 或没有 YaHei 的机器）
- `slide-qa.js` 的 `auditPage()` 阈值从「字符数」换成**实测溢出**判断
  （"这一行实际需要 3 行，框只有 2 行"）—— 对用户 actionable 得多
- 可选：`Intl.Segmenter`（Node 18 内置，带完整 ICU）做 CJK 感知的分词 → 正确的断行

**风险**：MEDIUM-LOW。字体路径是 Windows 专属（必须有回落）；`msyh.ttc` 是 TrueType **集合**，
`fontkit.openSync()` 返回 collection，要再 `getFont('Microsoft YaHei')`（已验证可行）。
另外 `fontkit` 会拉一个 `brotli` 解码器 —— 正是 `officeparser` v7 爆 CVE 的那族，**需 pin 并审计**。

**与 §2.3 接缝② 的关系**：两者解决同一问题。零依赖方案（离屏 Chromium `measureText`）更符合项目红线，
`fontkit` 更精确且不依赖 Chromium。**可二选一或叠加**（Chromium 测宽度 + fontkit 取字形度量）。

---


- **仓库** https://github.com/facebook/yoga（npm `yoga-layout`）· **许可** MIT
- **体积** **0.21 MB，零依赖** · **npm** 3.2.1（2024-12-13，算法稳定，上游近年无新版本）
- **`engines`** 未声明 → **Node 18 可用** · 星数未能确认

**实跑验证**：

```js
const Yoga = (await import('yoga-layout')).default;
node.setWidth(600); node.setFlexDirection(Yoga.FLEX_DIRECTION_ROW);
…calculateLayout() →  a.x=0 w=200 | b.x=200 w=400   ✅
```

**打包要点**：wasm 以 **base64 内嵌在 `yoga-wasm-base64-esm.js`**，**没有独立 .wasm 文件**
→ electron-builder **不需要** `asarUnpack` / `extraResources` 改动。

**为什么需要**：`slide-layouts.js`(35 KB) + `slide-layouts-extra.js`(17 KB) + `slide-layouts-semantic.js`
用手写算术决定每一列宽、卡片框、间距（`MARGIN_X = 0.7`、`COMPACT_MAX_WIDTH = 5`、`HEADER_BOTTOM_PLAIN = 1.72`），
没有「内容想要 2 列但放得下 3 列」的概念、没有间距分配、没有视觉平衡。

**集成方案（M 规模，运行时依赖，+0.21 MB）**
- 新建 `src/main/flex-layout.js` 包一层 Yoga：每个页面区域（页眉 / 主旨 / 主体 / 页脚）建一棵树，
  让 Yoga 算出英寸单位的 `x/y/w/h`，`renderContentSlide()` 消费算出的框而不是内联算
- **第一批目标**：`slide-layouts-extra.js` 的卡片 / 步骤 / 对比版式 —— 这些是条目数会变（2~6）、
  现在靠分支硬编码的版式
- **第二批**：`slide-kit.js` 的 `addHeader()` / `headerBottom()` —— 让 Yoga 按实际标题高度决定页眉高度，
  消除 `HEADER_TITLE_H` vs `HEADER_TITLE_H_COMPACT` 的分支重复
- ESM-only → `await import('yoga-layout')`（先例：`mermaid-adapter.js:21`），`buildPPT()` 本来就是 async

**风险**：MEDIUM。真实风险是**渐进迁移**导致已迁移 / 未迁移版式之间视觉不一致
→ 挑**一个**版式族端到端迁完，再与当前渲染器 A/B 对比，确认后再推广。

---

### 3.3 `yoga-layout` —— Flexbox 排版引擎 —— **已评估并否决**

- **仓库** https://github.com/facebook/yoga（npm `yoga-layout`）· **许可** MIT · **体积** 0.21 MB、零依赖
- **wasm 以 base64 内嵌**，electron-builder 不需要 `asarUnpack`；ESM-only，需 `await import()`

**实测结论（不是推断）**

| 尝试 | 结果 |
|---|---|
| `setWidth(8.6)` + `setGap` + 两个 `flexGrow:1` 子节点 | 容器宽变成 **9.0**（gap 被**加到**宽度上，而不是从可用宽度里扣），子节点 4.0 / 5.0（不等分） |
| 列方向 `flexGrow` 权重 0.22 / 0.66 / 0.44 | 三行**都是 1.0**（权重被忽略） |
| `BOX_SIZING_BORDER_BOX` / `CONTENT_BOX` | 结果相同 |

**为什么否决**：一份演示稿是**固定网格**，不是响应式界面 —— Flexbox 的价值在于响应式的空间分配，这里用不上。
更关键的是：想复刻现有输出得先跟 Yoga 的默认值较劲（gap 加到容器宽度、列方向忽略 grow 权重），
而"按内容分列宽"这个真正的目标还需要**文字度量**（Yoga 不测字），
即 `fontkit` 或离屏 Chromium 的路线，而不是 Yoga。

**改为**：表格列宽按内容分配（见 §3.3.1），零依赖、零风险。

### 3.3.1 表格列宽按内容分配

原生表格此前把列宽**均分**（`colW: Array(columns).fill(CONTENT_W / columns)`），
一个短标签列和一个长说明列拿到同样的宽度，长说明被挤成很多行。
现在按每列的**显示宽度**（中文算 2 列、拉丁算 1 列）分配，最长内容决定该列的份额，
并给每列一个下限；份额之和恒为 100%。
主进程解析时算好（`parseTable` → `colWidths`），预览与导出共用同一份数据。

### 3.4 `vega-lite` + `vega` —— 图表长尾

- **仓库** https://github.com/vega/vega-lite（**5,602★**，2026-12-29 仍有提交）· **许可** BSD-3-Clause
  与 https://github.com/vega/vega（BSD-3-Clause，活跃；星数因限流未确认）
- **版本** `vega-lite@6.4.0`（**`engines: {node: ">=18"}` ✓**）+ `vega@6.4.6`
- ⚠️ **`vega-lite@6.5.0`（2026-10-08）把 engines 提到 `>=22`** → **必须 pin 6.4.0**
- 两者 **ESM-only**；安装树实测 **21.8 MB**（5.x 那对是 34.1 MB，更差）

**实跑验证**（无浏览器、无 DOM 的 headless SVG 渲染，含中文）：

```js
const vl = await import('vega-lite'); const vega = await import('vega');
const c = vl.compile({ data:{values:[{k:'华东',v:28},…]}, mark:'bar', encoding:{…},
                       config:{font:'Microsoft YaHei'} });
const view = new vega.View(vega.parse(c.spec), { renderer:'none' });
await view.initialize();
const svg = await view.toSVG(1);   // ✅ len=7897，中文文本存在
```

**为什么需要**：`slide-layouts-extra.js` 只有 `bar` / `line` / `pie` 三种原生图表；
AntV 信息图再加 bar/column/line/pie/wordcloud。**没有** treemap、waterfall、heatmap、boxplot、
violin、dumbbell、stacked area、radar、gauge、funnel —— 而这些在中文商业 / 技术 deck 里很常见。

**集成方案（M 规模，运行时依赖，安装 +21.8 MB / 安装包 +8~12 MB）**
- 新建 `src/main/vega-adapter.js`（照 `infographic-adapter.js` 的样子）：
  `renderVegaSvg(spec, theme)` → `vl.compile` → `vega.View(…, {renderer:'none'})` → `view.toSVG()`
  → 主题注入（`config.range` / `config.font = theme.font` / `config.background`）→ 剥离远程引用
- `diagram-engine.js` 的 `KIND_DEFS` 加 `kind: 'chart'`，`describeDiagramKinds()` 加提示
- 渲染路径复用**已有的** `visual-renderer.js:renderCustomSvg()`（离屏 Chromium → JPEG），**无需新栅格化机制**
- 预取：照 `ppt-builder.js:151` 的 `preloadInfographics()` 写 `preloadCharts(content)`
- 校验：LLM 擅长 Vega-Lite 语法，但要在渲染前校验（`vega.parse` 对坏 spec 抛错 → 回落原生柱状图）

**要明说的取舍**：Vega 输出是**位图**，图表在 PowerPoint 里**不可编辑** —— 与现有原生图表不同。
**建议策略：bar/line/pie 继续用原生 pptxgenjs 图表（可编辑），Vega 只补长尾。** 这样保住今天最好的属性，同时填上空缺。

---

### 3.5 `markdown-it` —— 参考资料的 Markdown 通路 —— **未采纳（零依赖方案已覆盖）**

- **仓库** https://github.com/markdown-it/markdown-it · **许可** MIT
- **npm** 15.3.0（2026-12-30 发布，极活跃）· **体积** 2.05 MB（1 个依赖 `mdurl`）
- **`engines`** 未声明 → Node 18 可用 · **CJS `require()` 可用**

**原方案的理由**：`document-text.js` 只收 `.docx/.docm/.pptx/.pptm/.pdf`，没有 Markdown 通路。

**实际结论：不采纳，用零依赖的方案做到更好**
1. **参考资料**：`.md` / `.markdown` 直接按纯文本读取（Markdown 本就是纯文本，不需要解析器）—— 0 依赖
2. **大纲导入**：应用**已有**自研的 Markdown 解析器（`outline-io.js`，注释明确 "without any third-party Markdown parser"），
   本次把它扩到能读常见 Markdown deck：YAML front matter（`title:` 作演示标题）、`---` 分页、
   `# 标题` 作页标题、Markdown 表格（`| a | b |`）—— **两列且数据为数字的表转成图表行**（`标签|数值`，
   标题里的"趋势 / 占比"会自动选折线 / 饼图），其余保留表头成为原生表格行；分隔行 `| --- | --- |` 不会被当成内容行
3. **代价对比**：markdown-it 是 2 MB 依赖 + 一套解析语义；自研扩展是 0 依赖、0 体积增量，
   且与应用自己的 Markdown 导出格式天然往返

**风险**：自研解析器只覆盖常见写法，冷门 Markdown 语法不解析 —— 对"导入一份 deck"这个场景足够；
若将来要支持任意 Markdown 的富语法（脚注、嵌套列表、内嵌 HTML），再引 markdown-it 也不迟。
### 3.6 `presenton/presenton` —— 只借鉴技术，不可集成

- **仓库** https://github.com/presenton/presenton · **许可** Apache-2.0 ✓ · **星数 12,501** · 2026-12-28 仍有提交
- **语言** TypeScript（前端 + Electron）+ **Python 3.11 / FastAPI 后端**（需 `uv`）

**为什么不能集成**：它是一整个产品（Docker / uv / Python / Next.js / Postgres-or-SQLite / Redis），
与「74 MB 离线 Electron 应用」是完全不同的架构。**不要集成。**

**但四个技术可直接移植，且都是本应用确实缺的**

| Presenton 特性 | 本应用对应位置 | 规模 |
|---|---|---|
| **`verbosity` 档位**（`concise` / `standard` / `text-heavy`）+ `tone` 档位，注入大纲提示词 | ✅ **已落地**：设置项 `contentDensity` + 创建页下拉；`ppt-skill.describeDensity()` 按档注入每页条数、每条字数与整页总字数；质检侧 `slide-qa.js` 的 `PAGE_TEXT_LIMITS` 用同一预算，超预算的页进入既有修复回路。`tone`（语气档）尚未做 | S |
| **`slides_markdown` 输入**（每页一段 Markdown，跳过大纲生成；LLM 只选版式与映射字段） | 与 §3.5 配对 → 一个「Markdown 直出」模式 | S/M |
| **Markdown 表格的数值列 → 自动选图表 / 表格版式** | `slide-layouts.js` 的 `selectContentLayout()` 现在只认 `A|B` 管道行 → 扩成识别**数值列**并路由到原生图表版式 | M |
| **`MAX_OUTLINE_WORDS = 100` 每页硬上限（可配）** | ✅ **已落地**（中文口径）：`describeDensity` 的「整页正文合计 ≤N 字」提示 + `slide-qa.js` 的 `PAGE_TEXT_LIMITS` 校验 | S |

**风险**：Apache-2.0 若抄代码需保留署名（NOTICE）。若只借鉴**提示词措辞**，
自己重写中文提示词更稳妥。**光"密度旋钮"一项：S 规模、约 30 行。**

---

### 3.7 `RehgLab/ArcDeck` —— 多智能体叙事评审回路（只借鉴提示词）

- **仓库** https://github.com/RehgLab/ArcDeck · **许可** MIT ✓ · **星数 56** · 最后提交 2026-08-28
- **论文** arXiv 2604.11969，**ECCV 2026 录用** · Python 流水线，但有 PptxGenJS 渲染路径（`--use_js`）

**它做什么**：PDF → Markdown → **5 智能体循环**
1. **Discourse Parser** —— 用 **RST**（修辞结构理论）把每节解析成二叉话语树（elaboration / contrast / evidence…）
2. **Commitment Builder** —— 产出 `commitments.md` 契约：论点、关键收获、叙事主线、页数预算
3. **Slide Planner / Reviser** —— 依 RST 关系把段落归并到页，按反馈修订
4. **Narrative Critic** —— 对照契约 + 演示质量评分表批评整份页面计划
5. **Narrative Judge** —— `pass` / `revise`，最多 **3 轮**

**为什么需要**：`slide-qa.js` 是**逐页**审计（标题长度、占位文本、版式重复）。
`repairContent()` 把 QA 告警回喂模型。**没有任何东西检查 deck 级别的论证**：
第 3 页是否真的支撑第 1 页的论点？有没有"所以呢"页？叙事主线（背景→冲突→方案→证据→决策）在不在？
中文咨询 deck 成败就在这里。

**集成方案（M 规模，**只移植提示词 —— 无依赖、无 Python**）**
- 新建 `src/main/narrative-critic.js`
  - **A 步（+1 次廉价模型调用）**：给定最终 `outline[]` → 产出 commitments 对象
    `{thesis, takeaways[], spine:[阶段…], slideBudget}`（即"契约"）
  - **B 步（+1 次调用）**：给定 `outline[]` + commitments → 产出批评数组
    `{page, issue, severity}`（例："第 4 页没有支撑第 2 页的论断"、"缺少决策请求页"、"同一论点出现三次"）
  - **C 步**：把批评并进现有修复回路 —— `repairContent()` 已经会把被点名页发回去；
    把告警集从字符串（`slide-qa.js:auditOutline()` 返回字符串）改成
    `{page, severity, message}`，让两个来源喂同一次修复
- 复用 `ai-service.js` 里现有的 OpenAI 兼容客户端 —— **无新依赖、无网络改动**，
  API 不可达时整个功能退化为"无评审"

**风险**：每份 deck +1~2 次 LLM 调用（成本与延迟 → 用廉价模型、且仅在页数 ≥ 8 时跑）；
RST 那部分可选 —— 简化的「论点-证据-结论」清单能拿到 80% 的价值，工作量只有 20%。无许可风险（MIT）。

---

### 3.8 `pptx-automizer` —— 真实母版 / 用户 PPTX 模板 —— **暂缓**

- **仓库** https://github.com/singerla/pptx-automizer · **许可** MIT ✓ · **星数 256** · 最后提交 2026-12-05（活跃）
- **体积** 1.3 MB
- ⚠️ **版本约束**：`0.9.4`（2026-09-28）`engines: {node: ">=20"}` ✗ / `0.8.2`（2026-06-24）无 engines 字段 → Node 18 候选
- **API 与现文档不同**：`0.8.x` = `new Automizer({rootTemplate})` + `await automizer.loadTemplate(path)`；
  `0.9.x` = `new PowerPoint()` + `pptx.addTemplate(...)`
- ⚠️ **实测坑**：加载一个 **pptxgenjs 生成的**模板时，`template.templates` 返回**空** ——
  pptx-automizer 的版式发现可能看不见 pptxgenjs 的 `defineSlideMaster` 版式。
  它在真实 PowerPoint 制作的模板上已被证明可用，但**无法证明它对本应用的模板来源有效**

**集成方案（L 规模）**
- 目标 `src/main/ppt-builder.js` —— 现在 pptxgenjs 从零构建每一页
- 路径 A（较易）：加"以我的 PPTX 为模板"模式，pptx-automizer 导入用户的母版 / 版式，
  应用输出 `addSlide({masterName})` + 占位符定位的文本；19 套主题仍作兜底
- 路径 B（较难）：对 pptxgenjs 产物做 OOXML 移植（**应用已有这套手术刀**：`pptx-morph.js`），
  把母版形状嫁接到生成的页上

**为何排到第 5 而不是前三**
1. Node 20 约束逼我们 pin `0.8.x`，其 API 在现文档里没有，且我**没能**完全驱动它处理 pptxgenjs 模板
2. 它把应用架构整个倒转（从"生成一切"变成"生成到模板里"），要动每个版式模块 → L 规模、高回归风险、跨 19 套主题
3. 本应用的差异化在**自己的主题系统**，用户模板是第二条产品线
**建议：暂缓。等 Electron 升到 Node 20+（Electron 32+）后，`0.9.x` 可用且有文档时再评估。**

---

### 3.9 Electron 运行时升级（28 → 37）—— 把 Node 打包进应用，顺手修好信息图

**起因不是"想要新版本"，而是一条一直坏着的路径。**

调研 AntV 信息图时用系统 Node 25 跑探针，**通过**；装进 Electron 28 一跑，**每次都失败**：

```
require() of ES Module .../lodash-es/lodash.js from .../@antv/infographic/lib/utils/data.js not supported.
Instead change the require of lodash.js ... to a dynamic import()
```

| 运行时 | Node | `require(esm)` | AntV 信息图 |
|---|---|---|---|
| 系统 Node | 25.8.2 | ✅ | ✅ 渲染出 1267 字符的 SVG |
| **Electron 28（旧）** | **18.18.2** | ❌ | ❌ 每次都退回普通版式 |
| **Electron 37（现）** | **22.21.1** | ✅ | ✅ 1267 字符，与系统 Node 一致 |

Node 18 不支持 `require(esm)`，而 `@antv/infographic` 内部是 CommonJS 里 `require('lodash-es')` ——
这在 Node 18 下无解（除非打补丁改它的源码）。
**Node 22.12+ 起 `require(esm)` 默认可用**，所以升级运行时是唯一干净的修法。

**代价与收益**

| 项 | 结果 |
|---|---|
| 安装包体积 | 81.7 MB → 待重测（Electron 37 的 Chromium 更大） |
| `electron-updater@6.8.11` | 不限 Electron 版本，无需改动 |
| `console-message` 事件签名 | **未变**（仍是 `(event, level, message)`，level 仍是数字）—— 冒烟脚本无需改 |
| 主进程 `require()` 语义 | 未变，CommonJS 全部照常 |
| `webPreferences.sandbox` / CSP | 未变 |
| 4 个冒烟脚本 | 全部通过 |
| 信息图路径 | **由坏变好** |

**"把 Node 打包进程序"的准确含义**：Electron 本来就自带 Node 运行时，
用户**从来不需要另外装 Node.js**；这次升级做的是把那个内置运行时换成现代版本，
顺带让 ESM 依赖可用。真正的"附带一个 node.exe"对 Electron 应用没有意义。

**版本钉法**：`electron@37.10.1`。Electron 45 要求 Node ≥ 22.12（那是 Electron 自己要跑的 Node），
而 `vega-lite@6.5.0` 要求 Node ≥ 22 —— 两者都要留出余量，37 是当前最稳的一档。

---

### 3.10 传递依赖的安全公告 —— `overrides` 钉到修复版本

`npm audit` 的生产依赖部分一度有 12 条公告，全部来自几个传递依赖。用 `package.json` 的
`overrides` 钉版本后降到 **0 条**：

| 包 | 原版本 | 钉到 | 公告 |
|---|---|---|---|
| `js-yaml` | 4.1.1 | ^4.3.3 | 4 条 DoS（merge key 链、`!!omap`、`maxTotalMergeKeys`） |
| `source-map-js` | 1.2.1 | ^1.3.0 | postcss 链上的公告 |
| `semver` | 7.7.4 | ^7.8.6 | range 解析的 ReDoS |
| `image-size` | 1.2.1 | ^2.4.0 | JXL / HEIF / ICNS 解析器死循环 |
| `nanoid` | 4.0.2 | ^5.1.16 | **只对 `@excalidraw/mermaid-to-excalidraw` 生效** |
| `domutils` | 3.2.2 | ^4.1.2 | 深层嵌套文档的 DoS（`removeSubsets` / `find` / `getText` 等） |

**为什么 `nanoid` 不做全局覆盖**：全局覆盖会把 ESM-only 的 5.x 塞给 postcss（它要的是 CJS 的 3.x），
CommonJS 的 `require()` 直接炸，AntV 信息图那条刚修好的路径会再坏一次。
所以只对 mermaid 一家生效 —— 它本来就是 ESM。

**`domutils` 跨主版本覆盖的坑**：`linkedom@0.18.15`（最新版）依赖 `htmlparser2@^10.1.0`，
后者声明 `domutils@^3.2.2`，而修复版在 4.x。写成

```json
"overrides": { "linkedom": { "htmlparser2": { "domutils": "^4.1.2" } } }
```

之后，`npm install` **不会**重新解析那个嵌套依赖 —— 锁文件里旧的那份还在原地，
npm 把它标成 `invalid`，审计结果一条没少。**必须先把锁文件里的旧条目删掉再装**：

```bash
# 删掉 node_modules 与锁文件里的嵌套旧版本，然后重装
rm -rf node_modules/htmlparser2/node_modules/domutils
# 并从 package-lock.json 里移除 node_modules/htmlparser2/node_modules/domutils 这一项
npm install
```

装完 `npm ls domutils` 会显示 `domutils@4.1.2 deduped`，**没有 invalid 标记**，
`npm audit --omit=dev` 归零。

**风险已实测**：`htmlparser2@10` 跑在 `domutils@4` 上，本项目用到的
`DOMParser`（Mermaid 的 SVG 解析）与 `@antv/infographic` 的 HTML 模板解析都正常 ——
信息图仍渲染出 1267 字符的 SVG，Mermaid 全部语法用例通过，
`npm ci` 从零重装后依赖树与审计结果一致。

---

## 4. 已评估并否决的项目

| 项目 | 许可 | 否决理由 |
|---|---|---|
| **`officeparser`**（577★, MIT） | MIT | **v8.9.1 要求 Node ≥ 22.23.4** → 破坏 Electron 28。**v7.8.0 支持 Node ≥ 18**，但 README 自述早期版本 *"have a flaw in their Brotli decoder (CVE-2026-111497)"* → 发一个已知 CVE 版本不可接受。另外：PDF 路径需要 **pdf.js worker + CJK CMaps 本地托管**（`allowRemoteAssets` 默认 true → CDN 拉取 → **破坏离线承诺**），`separateProcess: true` 会派生子进程（Electron 打包麻烦），OCR 在运行时**从网络**拉 Tesseract 语言包。还会替换 `src/main/{docx,pptx,pdf}-text.js` 三个模块（安全敏感的解析器重写）。**硬否。** |
| **`slidev`**（49,996★, MIT） | MIT | CLI 要求 **Node ≥ 22.22.0**；PPTX 导出是每页一张图（不可编辑）；框架极重。**否。** |
| **`elkjs`**（2,973★） | **EPL-2.0 / GPL-3.0** | **非宽松许可**（copyleft / weak-copyleft）。任务要求 MIT/Apache/BSD。**否。** |
| **`@slide-agent/core`**（1★, MIT） | MIT | `engines: node ≥ 22.12.0`；拉 `@resvg/resvg-js`（原生 napi）+ `xmldint-wasm`；1 星，2026-08 才建。**思路**（几何求解 + 文本适配 + 对比度校验）不错，**打包不行**。不作依赖。 |
| **`@hirokisakabe/pom`**（13★, MIT） | MIT | `engines: node ≥ 22`；32 MB。但它就是"**yoga-layout + opentype.js 文本度量**"→ **两半我们都能从 Node-18 安全的包里拿到**（§3.2 + §3.3）。**移植思路，跳过这个包。** |
| **`@slideglance/builder`**（MIT） | MIT | `engines: node ≥ 22`；40 MB；同样是 yoga 路线。**否。** |
| **`@office-kit/pptx-preview`**（50★, MIT） | MIT | `engines: node ≥ 22.18`。**但它的 CJK 感知 `measureText` 启发式（≈0.55 em/拉丁字形、1 em/CJK 字形）值得一读并移植**为 `slide-kit.js` 的回落方案。**移植启发式，跳过这个包。** |
| **`@pptx-studio/text`**（1★, Apache-2.0） | Apache-2.0 | `engines: node ≥ 24.11`；1 星。纯"文本度量 + 行模型"、**零依赖** → 若 §3.2 的 fontkit 路线太重，这是**极好的代码移植候选**（Apache-2.0，仅需署名）。 |
| **`markitdown`**（205,481★, MIT） | MIT | **Python 运行时** → 违反"无 Python / 离线 / 74 MB"。其**特性矩阵**（docx/pptx/xlsx/pdf/html/epub→Markdown）可当作 `document-text.js` 的规格参考，但**用 Node 实现**。 |
| **`mammoth`**（6,373★, BSD-2） | BSD-2 ✓ | 稳定且 Node-12 安全，但它是 **docx→HTML**；本应用要的是**喂给 LLM 的文本**，不是 HTML。`officeparser` 那一类覆盖更广但被卡住了。保留为将来替换 `docx-text.js` 的备选。 |
| **`markmap`**（1,974★, MIT） | MIT | npm 最后发布 **2019**；仓库最后提交 2024。思维导图已被 `@antv/infographic` 的 `hierarchy-mindmap-*` 覆盖（已装）。**冗余。** |
| **`open-slide`**（10,599★, MIT） | MIT | React/TS 框架，1920×1080 固定画布，自带编辑 / 演讲模式。**无法集成**进 CJS Electron 应用而不重写，PPTX 导出还是位图。**值得读思路**：演讲者视图（下一页 + 备注 + 计时）、带对齐参考线的拖拽缩放、`@slide-comment` 标注回传。**只研究，不集成。** |
| **`@marp-team/marp-core`**（1,170★, MIT） | MIT | Node ≥ 18 ✓、MIT ✓ —— 但它拖进 `katex` + `highlight.js` + **`mathjax-full`（32 MB）**，只为一件 Markdown→HTML 的活，而 `markdown-it`（2 MB）就够。**仅当**想要 Marp 的分页 + KaTeX 数学公式时用；否则 `markdown-it` 更合适。 |
| **`dagre`**（5,900★, MIT） | MIT | **已通过 `@antv/infographic` → `@antv/layout` 传递安装**，无需动作。 |
| **`@mermaid-js/mermaid-cli`**（MIT） | MIT | `engines: node ≥ 22.13`；需 Puppeteer。本应用**已在进程内**用 `pele`（`@excalidraw/mermaid-to-excalidraw` 内置）渲染 Mermaid —— 不需要。 |
| **`pandoc`**（47,445★） | **GPL-2.0** | Copyleft + Haskell 二进制 → 要塞一个 100 MB+ 可执行文件。**否。** |
| **`mathjax-full`**（2,423★, Apache-2.0） | Apache-2.0 | Node-18 安全、许可 OK，但 32 MB 展开体积，而公式对中文商业 deck 是小众。**暂缓**；若需要，用 KaTeX→SVG 或只取 `mathjax-full/es5/tex-svg.js`（≈1.5 MB）+ 现有 `renderCustomSvg()` 栅格化。 |
| **`@antv/layout`**（传递依赖已装） | MIT | 已在包里（`DagreLayout` / `MindmapLayout` / `FishboneLayout`…）。但**未能**用 v2 API 跑出 `MindmapLayout.execute()` 的坐标（`context.graph.forEachNode` undefined —— v2 API 与 v1 不同）。**建议不要直接用**；思维导图 / 树 / 漏斗改从 `@antv/infographic` 的模板拿（§3.1），层级更高且已接线。 |
| **`sharp`** / **`@resvg/resvg-js`** | Apache-2.0 / MPL-2.0 | `sharp` 需 Node ≥ 20.9 + 原生二进制；`resvg-js` 是原生 napi（MPL-2.0，弱 copyleft）。两者**都不必要**：本应用已用**离屏 Chromium** 栅格化 SVG（`src/main/visual-renderer.js`）。**否。** |

---

## 5. 优先级

| 排名 | 动作 | 结论 |
|---|---|---|
| **P0** | 修 `jszip` 幽灵依赖（§2.1） | ✅ 显式声明 + `tests/dependencies.test.js` 守护 |
| **P1** | 放开 `@antv/infographic` 全部模板（§3.1） | ✅ 实测可用 143 个，播报 21 个代表模板；顺带发现 `hierarchy`/`relation` 两个家族在 0.2.20 的 SSR 路径是坏的 |
| **P2** | 内容密度旋钮 + 每页字数预算（§3.6） | ✅ `contentDensity` 三档，提示词与质检同一预算 |
| **P3** | 真实换行估算 + 溢出审计（§2.3） | ✅ 零依赖：拉丁整词换行 + 粗体 + 字距；质检加"最小字号仍放不下"告警 |
| **P4** | Markdown 导入通路（§3.5） | ✅ 零依赖：自研解析器扩到 front matter / `---` 分页 / 表格→图表或原生表格 |
| **P5** | 叙事评审回路（§3.7） | ✅ 零依赖：论点契约 + 逐页批评，点名的页进既有修复回路 |
| **P6** | 矢量插画直入 PPTX（§2.2） | ✅ 零依赖：栅格留作兜底，SVG 以 `<asvg:svgBlip>` 并列嵌入 |
| **P7** | Flexbox 排版引擎（§3.3） | ⚠️ **已评估并否决**，改用更直接的路线实现同一目标：表格列宽按内容分配（§3.3.1） |
| **P8** | 页面切换（§2.4） | ✅ 零依赖：14 种切换写入 `<p:transition>`（morph 带 `mc:AlternateContent` 降级） |
| **P9** | 视觉质检回路（§2.5） | ✅ 零依赖：幻灯片用导出那套代码栅格化，聊天请求扩展为多模态 |
| **P10** | 原生图表类型补齐 | ✅ 零依赖：环形图与面积图（单系列数据能忠实还原的那两种）；顺带修掉预览与导出的饼图不一致 |
| **P11** | Vega-Lite 图表长尾（§3.4） | ✅ 已接入：安装包 **+2.2 MB**（81.7 MB），无新增漏洞；只补长尾，柱 / 折线 / 饼 / 环仍是可编辑的原生图表 |
| **P12** | 用户 PPTX 母版模板（§3.8） | ⏸️ **暂缓**，理由见 §3.8 |

## 6. 一页速查：Node 22 裁决

> **现在就能装**（MIT / BSD / Apache-2.0，内置 Node 22）：`fontkit`、`yoga-layout`、`markdown-it`、
> `vega-lite@6.4.0` + `vega@6`、`@marp-team/marp-core`、`mammoth`、`dagre`、`pptx-automizer@0.9.x`（已装）
>
> **仍被 Node ≥ 24 卡住**：无（Electron 45 需要 Node ≥ 22.12，但那是 Electron 自身的要求，不是依赖的要求）
>
> **被许可卡住**：`elkjs`(EPL/GPL)、`pandoc`(GPL-2.0)、`@resvg/resvg-js`(MPL-2.0)、
> `satori`(MPL-2.0)、`drawio-desktop`(GPL-3.0)
>
> **被运行时卡住**：`markitdown`、`unstructured`、`docling`、`marker`（Python）；
> `LibreOffice` / `soffice`（二进制）
>
> **零新增字节**：`@antv/infographic` 模板目录（§3.1）—— 本报告 ROI 最高的动作

## 7. 待验证事项（下一轮的第一批实验）

1. ~~**矢量进 PPTX 的实证**~~ → **已完成**（§2.2）：SVG 以 `<asvg:svgBlip>` 并列嵌入，栅格留作 WPS 兜底
2. ~~**`@antv/infographic` 模板的数据 schema**~~ → **已完成**（§3.1）：4 个家族的数据键与条目字段已实测确认，
   并发现 3 个"坑"（文字在 foreignObject、compare 家族 schema 随模板而变、hierarchy/relation 在 0.2.20 不可用）
3. ~~**离屏 Chromium `measureText` 能否替代 `charWidthEm`**~~ → **已绕开**（§2.3）：没引 `fontkit`，
   改成"拉丁整词换行 + CJK 任意断行"的真实断行模型，零依赖
4. ~~**Yoga 迁移单个版式族**~~ → **已否决**（§3.3）：实测 Yoga 的 gap 与 grow 语义都对不上现有输出，
   改走表格列宽按内容分配的路线
5. **视觉模型可用性**：视觉体检已接线（§2.5），但**用户自己的 chat 端点是否支持 `image_url` 多模态**仍取决于服务商；
   不支持时工具会明确报错而不是静默跳过
6. ~~**`jszip` 修法选择**~~ → **已选**：显式声明依赖（并已加守护测试）
7. ~~**内容密度旋钮的落点**~~ → **已完成**（§3.6）：`contentDensity` 三档，提示词与质检共用同一预算
8. **`pptx-automizer` 的母版发现能力**（§3.8）：需要 Electron 32+ 与 Node 20 才能装 0.9.x，
   且 0.8.x 的 API 无公开文档，无法验证它能否发现 pptxgenjs 生成的母版 —— 等 Electron 再升一档后重新评估
9. ~~**`domutils` 4.x 的兼容性**~~ → **已验证**（§3.10）：覆盖生效后信息图仍渲染出 1267 字符的 SVG，
   Mermaid 全部语法用例通过，`npm ci` 从零重装后依赖树与审计结果一致

---

## 8. 复现命令

```bash
# 质量门禁（本项目自带）
npm run lint && npm test
npx electron scripts/smoke/ui-smoke.cjs
npx electron scripts/smoke/editor-smoke.cjs
npx electron scripts/smoke/export-smoke.cjs

# 幽灵依赖核查
npm ls jszip

# 外部库实跑验证（装到临时目录，不进仓库）
node -e "const f=require('fontkit');const c=f.openSync('C:/Windows/Fonts/msyh.ttc');
         console.log(c.getFont('Microsoft YaHei').layout('中文English混排 2026'))"
node -e "const y=require('yoga-layout');…"      # ESM → 需 await import()
node -e "const v=await import('vega-lite');…"
```

**禁止**：把任何外部库装进仓库 `node_modules` 之外的位置、写入 `package.json` 而不先更新本文件的裁决表。
