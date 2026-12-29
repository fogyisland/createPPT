# 质量检查清单（qa-checklist）

## 1. 生成前自动检查（`src/main/slide-qa.js` → `auditOutline`）

`ppt-builder.buildPPT` 在渲染前调用 `auditOutline(outline)`，结果并入返回的 `warnings`；**警告不阻止生成**，前端状态栏显示「PPT 已生成 (N 项警告)」并在控制台输出明细。

| 规则 | 触发条件 | 警告文案示例 |
| --- | --- | --- |
| 空大纲 | 非数组或无页面 | `大纲内容为空，无法生成 PPT` |
| 异常页 | 页面不是对象 | `第 N 页数据格式异常` |
| 缺少标题 | 第 3 页起标题为空 | `第 N 页缺少标题` |
| 标题过长 | 第 3 页起标题 > 34 字 | `第 N 页标题过长（M 字），建议精简到 34 字以内` |
| 要点过多 | 第 3 页起要点 > 6 条 | `第 N 页要点过多（M 条），版式最多展示 6 条` |
| 缺少主旨 | 第 3 页起 `summary` 为空 | `第 N 页缺少内容主旨（summary），标题下方的主旨框将为空` |
| 主旨过长 | 第 3 页起 `summary` > 50 字 | `第 N 页内容主旨过长（M 字），建议精简到 45 字以内` |
| 主旨重复 | `summary` 与标题完全相同 | `第 N 页内容主旨与标题重复，请写出核心判断而不是重复标题` |
| 要点过少 | 第 3 页起非章节页只有 1 条且 < 12 字 | `第 N 页要点过少（只有 1 条短语），请补充到 3–5 条有信息量的要点` |
| 空白内容页 | 第 3 页起无要点且不是章节页 | `第 N 页没有正文内容，将显示为空白内容页` |
| 占位文本 | 任一页标题或要点含 `TODO / TBD / lorem ipsum / 待补充 / 待完善 / 此处填写 / 请输入 / 示例文本 / xxx`（不区分大小写） | `第 N 页标题包含占位文本，请替换为正式内容` |
| 单条过长 | 多条要点时单条 > 48 字；仅 1 条时 > 85 字 | `第 N 页第 M 条过长（L 字），可能被缩小字号或截断` |
| 版式重复 | 相邻两个内容页 `selectContentLayout` 结果相同且非 `section` | `第 N 页与上一页版式相同（layout），建议错开版式节奏` |

设计边界：

- 封面（index 0）与目录（index 1）不检查标题 / 要点，只做占位文本检查。
- 「第一部分 章节名」这类章节页（`isSectionTitle`）允许没有要点或仅 1 条说明。
- 合格示例 deck（见 `tests/slide-qa.test.js` 的 `cleanOutline`）必须返回 `[]`，新增规则不得引入误报。

## 1.5 模型输出归一化（`src/main/outline-schema.js`）

`generateContent` 与 `repairContent` 都不直接相信模型返回的 JSON：先经 `normalizeOutlinePlan(raw, { pages, topic })` 归一化为严格 Plan：

- 根可以是 `{ title, outline: [...] }` 或裸数组；缺少 `outline` 返回 `{ content: null }`，调用方回退占位大纲。
- 页数上限 40；标题 60 字、`summary` 100 字、单条要点 140 字、备注 400 字，超长截断并记录 `repairs`。
- `summary` 兼容别名 `keyMessage / key_message / coreMessage / mainIdea / keyIdea / thesis / gist / takeaway / message / essence / mainPoint / subtitle`；非字符串时取其中的文本。
- `content` 兼容别名 `points / bullets / keyPoints / key_points / items / details / descriptions / body`；是字符串时按行拆成列表；数组项支持字符串、数字、`{ value, label }`（合成 `值|说明`）、`heading + description`（合成 `标题：说明`）、`{ text | point | keyPoint | description | title | name | content }`。
- JSON 容错（`src/main/json-repair.js`）：去掉代码围栏、修复缺少的逗号 / 尾逗号 / 字符串内裸换行；回复被截断时按括号深度回收完整的页对象（`partial: true`），`generateContent` 再以最多 12000 `max_tokens` 重试一次。
- 控制字符（XML 非法字符）替换为空格并折叠空白，避免生成损坏的 PPTX。
- 第 1/2 页缺标题时补「封面 / 目录」；页码按顺序重写为 1..N。
- `visual`（或 `motif`）经 `normalizeMotif` 校验，非法值清空并交给 `selectMotif` 自动匹配。
- `repairs` 仅通过 `console.warn` 输出，不打断用户流程。

相关单测：`tests/outline-schema.test.js`。

## 1.6 质检修复回路（`repairContent`，UI 入口「AI 质检修复」）

1. 先 `syncOutlineFromEditor()` 把编辑器内容写回 `currentContent`。
2. `repairContent` 调用 `auditOutline`；无警告直接返回 `{ repaired: false }`，不请求模型。
3. 有警告时用 `collectFlaggedPages` 解析出被点名的页码（匹配「第 N 页」；若警告不含页码则整份大纲都送修）。
4. 只把这些页面（`page` 重编号 + `visual`）与质检问题发给模型（`buildRepairPrompt`，temperature ≤ 0.4，timeout 60s），要求返回 JSON 数组补丁，并明确「保持原有观点与事实，不编造数据」。
5. `mergeRepairPatches` 按 `page` 合并补丁（缺省字段沿用原值，非法页码回退到同名序号），再经 `normalizeOutlinePlan` 归一化。
6. 重新 `auditOutline`：`warnings` 为剩余问题，`repairedPages` 为本次重写页码。
7. 前端收到 `repaired: true` 后清空已生成配图、重绘编辑器，并提示「AI 已重写 N 页，仍有 M 项警告」或「质检全部通过」。

单测覆盖：无警告不调模型、只送修问题页、合并补丁、修复后仍有剩余警告、缺 API Key / 返回非法 JSON 报错（`tests/ai-service.test.js` → `QA-driven repair loop`）。

## 2. 版式层不变式（由代码与单测保证）

- 图片：始终按内在宽高比 `cover` 居中裁切（`slide-kit.buildImagePlacement`），不拉伸；`tests/image-meta.test.js`、`tests/ppt-builder.test.js` 断言 `srcRect` 与 `cx/cy`。
- 字号：`fitFontSize` 在给定框内自适应缩小，且不低于 `minSize`；卡片组使用统一字号，不出现同排大小不一。
- 对齐：正文 / 卡片文字左对齐；卡片文本共享顶部对齐基线（`estimateTextHeight` 计算统一文本带高度）。
- 数据诚实：`chart` 版式使用原生 `addChart(pptx.ChartType.bar, ...)`，数值与类别直接来自 `parseChartSeries(items)`；`KEY INSIGHT` 面板的最高 / 均值 / 最低 / 极差由同一数组计算。`tests/ppt-builder.test.js` 断言 `chart1.xml` 中 `<c:barChart>`、`课前备课`、`<c:v>85</c:v>`。
- 备注：`ppt-builder.attachNotes` 为每一页（含结尾页）写备注；`notesSlide1/4/5` 有测试覆盖。
- 对比度：19 个内置主题与任意品牌色自定义主题都满足 `muted ≥ 4.5`、`primaryText ≥ 3.0`、`onPrimary ≥ 3.5`、`accentOnPrimary ≥ 2.1`、`accentOnLight ≥ 2.4`（`tests/slide-layouts.test.js`）。

## 3. 自动化验证流程（每次改动必跑）

```powershell
npm run lint
npm test
# 本地出图冒烟（Electron 隐藏窗口 → JPEG 到 D:\Temp\opencode\visual-smoke）
.\node_modules\.bin\electron.cmd D:\Temp\opencode\smoke-visual.cjs
# 打包同步（内部再跑一遍 lint + test，失败则不拷贝）
python scripts/copy-to-up.py
```

## 4. 人工目检清单（导出 PNG 后逐页检查）

1. 封面：标题、副标题是否清晰可读；右侧配图主体是否落在裁切窗口内（无切头、无主体贴边）。
2. 目录：章节卡片是否与章节页数量一致；章节名是否去掉了「第X部分」前缀。
3. 数据 / 图表页：图上数字与 items 原文一致；KEY INSIGHT 文字没有溢出面板；单位统一。
4. 图文页：左侧要点是否换行合理、未被截断；配图与页面语义（母题）是否匹配，相邻页母题不重复。
5. 步骤 / 对比页：文字是否在卡片内；VS 圆标不压文字。
6. 章节页 / 结尾页：转场语正常；自动追加的最后一页标题为「Thanks」（副标题「感谢聆听，欢迎交流与提问」，Kicker `THANK YOU`），不出现「谢谢观看」或空白结束页；总页数 ≥ 5 的大纲至少包含 1 个章节页，正文有「节」结构。
7. 主题一致性：切换主题（含品牌色自定义）后配图与页面同色系；深色主题下装饰元素仍可见。
8. PowerPoint 打开无「需要修复」提示；备注面板中能看到每页讲者备注。

## 5. 常见问题定位

| 现象 | 排查点 |
| --- | --- |
| 点击「生成配图」提示需要 API Key / 图像模型 / 生图失败 | 设置 → 配图方式选的是「基于云端 AI 生图」；填写支持 `images/generations` 的服务与图像模型，或切回「本地生图」 |
| 配图全部同一张 | 大纲页面缺少区分度且关键词相同；检查 `visual` 字段或给标题更明确的语义词 |
| 生成 PPT 报「图片加载失败」 | `render-visual` 返回的 dataUrl 为空或不是合法 JPEG；查看 IPC 返回的 `error` 与控制台日志 |
| 关闭主窗口后进程残留 | `main.js` 是否在 `closed` / `before-quit` 中调用了 `disposeVisualRenderer()` |
| 自定义主题无效 | `themeId` 不是 `'custom'`，或 `customThemePrimary` 不是 6 位十六进制（会回退 `corporate`） |
| 测试断言 19 个主题失败 | 把自定义主题错误地加进了 `THEMES`，应使用 `createCustomTheme` / `resolveTheme` |
