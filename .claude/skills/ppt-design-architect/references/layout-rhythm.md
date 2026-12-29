# 版式节奏与视觉重心升级（layout-rhythm）

> 在已确定主题风格之后，AI 生成的 PPT 仍容易「像网页模板」「一眼 AI 味」：呆板、重复、缺乏呼吸感。
> 问题通常不在配色，而在**版式节奏、信息容器与视觉重心**。本文件给出 5 个可工程化的改进维度，以及 CreatePPT 中的代码落点。

## 1. 打破「每页都像卡片」的审美疲劳（视觉节奏交替）

**通病**：整份文档从头到尾都是「3 个圆角矩形框排成一排」。

**改善方案**：在版式调度逻辑中加入「连续重复惩罚机制」：

- 相邻两页不能使用相同 `layout_id`。
- 相邻两页不能是同一密度等级（`high / medium / low`）。
- 推荐节奏：
  - 高密度页（Bento / 对比表 / 三列卡片）之后，必须穿插低密度透气页（全屏大金句 / 左大数字 + 右结论 / 纯时间轴）。
  - 对称布局（2 / 3 / 4 列等宽）之间穿插非对称布局（3:7、4:6、主次大小卡）。

**密度分级参考**

| 密度 | 版式 |
| --- | --- |
| 低 | `cover_geometric`、`section_divider`、`quote_statement`、`hero_metric_split` |
| 中 | `before_after`、`frameless_columns`、`timeline_horizontal` |
| 高 | `bento_asymmetric`、`layer_stack`、数据表格 |

**CreatePPT 代码落点**

- 运行时版式判定在 `src/main/slide-layouts.js` → `selectContentLayout`，需要上下文（上一页 layout / 密度）时由 `slide-preview.js` → `buildPreviewModel` 顺序遍历并传入 `previousLayout`，同时让 `ppt-builder.js` 走同一入口，保证预览与导出一致。
- 校验规则（相邻页同版式、高密度后无低密度页）应加入 `src/main/slide-qa.js` → `auditOutline` 作为警告，并补 `tests/slide-qa.test.js`。
- 大纲提示词（`ai-service.js` → `buildOutlinePrompt`）需要提示「相邻页面形态错开」，与 `normalizeOutlinePlan` 的确定性回退共同生效。

## 2. 无框化（Frameless / 无边框）高级版式

**通病**：初级 AI 排版给每一段文字都画一个框（`border` 或底色块），导致页面拥挤廉价。

**改善方案**：砍掉约 50% 的矩形边框，改用三种更克制的视觉分隔：

1. **纯分割线布局**：只用 `1px` 细横线或竖线分隔模块（瑞士 / 杂志风精髓）。
2. **顶部色条 + 开放式排版**：只在标题上方放一根 `24px 宽 × 3px 高` 的短强调色横条，下方直接排文字，不加四周封闭边框。
3. **纯靠对齐与留白**：用 CSS Grid / 文本框左边界严格对齐基线，模块之间留 40–60px 宽间距，人眼会自动分组。

**CreatePPT 代码落点**

- `src/main/slide-kit.js`：`addHeader` 已有短彩条 + 主旨框；为 `cards / bullets` 增加 `frameless` 变体（仅左侧 2–3px 色条或顶部短横条，无外框、无阴影）。
- `slide-layouts.js` 中 `renderCards / renderBullets / renderCompare` 目前使用 `cardLine + CARD_SHADOW`，无框化需从这些渲染函数入手，而不是简单删 `addRect`。
- 预览端 `src/preview-render.js` 用同款 CSS 实现，两端同步修改。

## 3. 内容结构专属的语义化版式

**通病**：版式库只有「两栏、三栏、四栏」，不管内容都往框里塞，自然死板。
需要补齐 4 类表现力更强的语义结构：

| 语义版式 | 结构特征 | 实现要点 |
| --- | --- | --- |
| 前后对比（Before vs. After） | 左灰暗 / 降透明度呈现「痛点 · 现状」→ 中间箭头或 `VS` → 右主题高亮卡片呈现「方案 · 收益」 | `compare` 版式升级：左右两列使用不同的底 / 透明度，而非镜像对称 |
| 漏斗 / 金字塔 / 阶梯递增 | 带方向感的层级递进图 | 纯 SVG 或 `clip-path` + Flexbox；PPTX 端用 `pptxgenjs` 原生矩形阶梯 + 数值标签，保持可编辑 |
| 中心辐射 / 架构分层（Layer Stack） | 「底层基础设施 → 中间服务层 → 上层应用层」横向堆叠色带，带轻微间距与左侧垂直标签 | 新增 `layer_stack` 版式：每层为一个矩形带（高度随条目数自适应），左侧竖排层名 |
| 图文穿插「破框感」 | 右半屏满出血图片，或 96px 半透明大序号（透明度 6%）垫在文字后方 | `image` 版式支持 `bleed` 变体；背景序号用文本框透明度实现，PPTX 与预览共用同一描述符字段 |

**CreatePPT 代码落点**

- 新增版式必须：`slide-layouts.js` 选择 + 渲染 → `slide-preview.js` 描述符 → `preview-render.js` 预览 → `tests/slide-layouts.test.js`、`tests/slide-preview.test.js` 同步。
- 解析逻辑放 `slide-content.js`（例如漏斗 / 阶梯可由 `parseSteps` 扩展），不要在渲染函数里临时猜结构。

## 4. 文字微排版（Micro-Typography）

**通病**：「标题 + 一整段长文本」，观众 3 秒内抓不到重点。

**改善方案**

- **禁止长段落**：在 JSON Schema 校验层限制单条要点不超过 **18–24 个汉字**（CreatePPT 当前 `outline-schema.js` 上限为 36 字，可针对 `cards / frameless_columns` 槽位收紧），并拆为 **加粗短前缀 + 冒号 / 换行 + 精炼说明**。
  - 示例：`环境割裂：仅支持单一系统，异构站点无法统一纳管`
  - 运行时解析可用第一个 `：` / `:` 拆出 `prefix` 与 `detail`，两端渲染分别加粗 / 常规。
- **行高与字距微调**：大标题收紧字距（`letter-spacing: -0.02em`，PPTX `charSpacing: -1~-2`）、行高 1.2 显得紧凑有力；正文行高 1.6 降低压迫感。
- **中英文混排与数字对齐**：金额、百分比、KPI 指标使用 `font-variant-numeric: tabular-nums`，表格与并列卡片数字垂直绝对对齐；数字使用几何无衬线 / 等宽字体（Inter / JetBrains Mono），中文保持 HarmonyOS Sans / Source Han Sans / Microsoft YaHei。PPTX 端通过 `theme.numFont` 与 `theme.font` 分别设置数字与中文文本框字体。

**CreatePPT 代码落点**

- 前缀拆分工具放 `slide-content.js`（如 `splitPointPrefix`），预览与 PPTX 共用，禁止只在单侧实现。
- 字号下限：`fitFontSize` 的 `minSize` 不得低于 11pt；更推荐在生成 / 改稿阶段用 `repairContent` 触发「精简重写」，而不是让字号无限缩小。

## 5. 封面、目录与章节过渡页的「海报级」变体

**通病**：正文尚可，但封面 / 目录 / 章节页是白底中间一行黑字。

**改善方案**

- **封面 3 种高反差构图**
  1. 左文右几何图形阵列：SVG 生成抽象点阵 / 等高线 / 波纹（确定性 seed，与主题色联动）。
  2. 深色大标题 + 底部元数据信息条（演讲人 / 日期 / 版本）。
  3. 满出血几何：超大低透明圆形 / 弧带 + 左对齐标题。
- **章节过渡页（Section Divider）**
  - 强制反色模式：正文浅底，章节页切到深色主题底（`theme.primary` 满铺或渐变），只放超大号章节序号（`01`）+ 章节主标题 + 极简副标题，建立「起承转合」。
  - CreatePPT 当前 `renderSection` 已使用主色满铺 + 超大序号，可继续增强：反色一致性检查、序号使用 `theme.numFont`、副标题更克制。
- **目录页**：避免简单编号列表，使用大号序号 + 细分割线 + 章节副标题，与章节页同一视觉语言。

**CreatePPT 代码落点**

- `src/main/slide-layouts.js` → `renderCover`、`renderToc`、`renderSection`、`renderClosing`；对应 `preview-render.js` 中的 cover / toc / section 渲染函数。
- 几何装饰必须用确定性算法（参考 `visual-art.js` 的 `hashString / seededRandom`），保证同一 deck 反复导出视觉一致。

## 6. 落地顺序建议

1. **P0**：微排版前缀拆分 + 无框化 `cards / bullets` 变体 + 节奏校验（`auditOutline` 相邻页同版式警告）。
2. **P1**：`bento_asymmetric`、`layer_stack`、`timeline_horizontal` 三套语义版式 + `before_after` 升级；封面 / 章节页海报级变体。
3. **P2**：图文 `bleed` 破框、半透明背景序号、漏斗 / 金字塔 SVG 变体。
