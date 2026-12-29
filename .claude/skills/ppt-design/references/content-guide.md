# 内容规范（content-guide）

## 大纲 JSON 结构

`buildOutlinePrompt(topic, pages)` 要求模型只返回一个 JSON 对象：

```json
{
  "title": "演示文稿主标题（有观点、有张力，12–24 字）",
  "outline": [
    { "page": 1, "title": "封面", "summary": "一句话副标题", "content": [], "notes": "开场白", "visual": "horizon" },
    { "page": 2, "title": "目录", "summary": "", "content": [], "notes": "介绍脉络", "visual": "compass" },
    { "page": 3, "title": "第一部分 章节名", "summary": "本章核心议题", "content": ["子议题 1", "子议题 2"], "notes": "章节转场语", "visual": "layers" },
    { "page": 4, "title": "结论式页标题", "summary": "这一页的核心判断（18–42 字）", "content": ["要点 1", "要点 2", "要点 3"], "notes": "讲解要点", "visual": "growth" }
  ]
}
```

- `outline` 恰好 `pages` 页（不含自动追加的「Thanks」页），`page` 从 1 连续编号；第 1 页封面（`summary` 写副标题），第 2 页目录（`summary` 与 `content` 留空，目录由章节页自动生成），最后一页（第 `pages` 页）固定为「总结与行动」页。
- 遵循演示文稿理论框架「开头—主体—结尾」（结论先行、以上统下、逻辑递进、首尾呼应）：
  - **开头**：封面（观点式主标题 + 一句话副标题）+ 目录（全篇逻辑主线）。
  - **主体**：必须有「节」结构（有节才有重点）——总页数 ≥ 5 时至少 1 个章节页，页数越多按正文页数递增（`chapterBudget`）；按「为什么 → 是什么 → 怎么做 → 会怎样」的论证链分章，每章以「第一部分 章节名」「第二部分 章节名」开场，`summary` 写本章核心议题，`content` 写 1–3 条子议题；章内按「结论 → 依据 → 行动」组织 1–4 个内容页（页数紧张时 1 个内容页即可，页数充足时 2–4 个）。禁止跳过章节页直接平铺内容页。
  - **结尾**：大纲最后一页为「总结与行动」页（回顾 2–4 条核心结论 + 下一步行动/展望）；程序自动在这之后追加一页「**Thanks**」（`ppt-builder.renderClosing`，标题「Thanks」、副标题「感谢聆听，欢迎交流与提问」），作为全篇最后一页。
- 内容页三件套缺一不可：**结论式标题 + `summary` 内容主旨 + `content` 3–5 条要点**。禁止只写标题。
  - `summary`：18–42 字的一句话核心判断，回答「所以呢」，不得与标题重复，不得写成短语标签；显示在标题下方的主旨框（`slide-kit.drawSummaryBox`）。渲染时兼容别名 `keyMessage / coreMessage / mainIdea / thesis / gist / takeaway / message`。
  - `content`：每条 14–36 字，含事实、依据、机制、做法或案例的完整短句；禁止名词短语堆砌、空泛口号或复述 `summary`。渲染时兼容别名 `points / bullets / keyPoints / items / details / descriptions / body`。
- 每页 `notes`：1–3 句口语化演讲备注（40–90 字）。
- 每页 `visual`：从母题目录中选一个 id（见 `motifs.md`），可留空。
- 模型输出容错：`json-repair.js` 修复缺逗号/裸换行/尾逗号等畸形 JSON，截断回复保留完整页面并自动放大 `max_tokens` 重试一次；`outline-schema.js` 归一化后 `summary` 最长 100 字。

## 参考资料（上传文件）

左侧「创建演示文稿」的主题框下方可上传一份参考资料（Word `.docx/.docm`、PDF `.pdf`、PPT `.pptx/.pptm`，最大 60MB），主进程解析为纯文本后，`buildReferenceSection(reference)` 会把前 `MAX_REFERENCE_CHARS = 12000` 字注入大纲提示词（`【参考资料】` 段），并要求模型「只引用资料中明确出现的事实、数据、案例与观点，不得编造或改动数字；提炼成观点句，不逐字照抄」。改稿 / AI 质检修复目前不带参考资料。

| 格式 | 解析实现 | 输出 |
| --- | --- | --- |
| Word | `docx-text.js`：`zip-reader.js` 解包 `word/document.xml`，按 `<w:p>` 段落提取 `<w:t>` / `<w:tab>` / `<w:br>` | 每段一行纯文本 |
| PPT | `pptx-text.js`：按 `presentation.xml` 的 `sldId` 顺序读取幻灯片正文，提取 `<a:p>` / `<a:t>` | `【第 N 页】` 分节文本 |
| PDF | `pdf-text.js`：自行扫描间接对象、展开对象流、遍历页面树、按字体 `ToUnicode` CMap 解码 `Tj/TJ/'/"` 文本算子，支持 `FlateDecode` | `【第 N 页】` 分节文本 |

- 限制与兜底：不支持旧版 `.doc/.ppt`（提示另存为 `.docx/.pptx` 或导出 PDF）；`.xlsx/.xls` 与其它格式直接拒绝；扫描版 PDF（纯图片、无文本层）解析不到文本时提示「需要 OCR 后再上传」；文件解析文本最多保留 150000 字（`MAX_EXTRACTED_CHARS`），超出时界面显示 `clipped` 提示，而提示词只取前 12000 字。解析结果不写入设置文件，仅保存在渲染进程内存并在「参考资料」卡片中显示文件名、类型与字数，可随时移除。
- 依赖约束：不引入 jszip / pdf-parse / mammoth / pdfjs 等第三方包，全部使用 Node 内置 `zlib` + `Buffer` 解析；ZIP64 与加密 PDF 暂不支持，会给出明确报错。
- 测试：`tests/document-text.test.js` 用内存构造的最小 ZIP / PDF 样本覆盖三种格式、中文 ToUnicode、对象顺序、错误提示。

## 内容方向（使用场景）

左侧「创建演示文稿」的「内容方向」选择器决定提示词里的受众、语气、叙事结构、证据偏好与禁忌；不支持自由填写，只能从下表选择（`contentDirection` 保存在设置中，默认 `auto`）。`content-directions.js` 是唯一事实来源，`index.html` 选项与 `renderer.js` 的提示文案由 `tests/content-directions.test.js` 强制同步。

| id | 名称 | 目标受众 | 推荐叙事结构 | 证据偏好 |
| --- | --- | --- | --- | --- |
| `auto` | 自动判断 | 由模型按主题推断 | 按所选场景 + 理论框架 | 公开事实与可验证数据 |
| `executive` | 经营决策汇报 | 决策层、高管、董事会 | 核心判断 → 依据 → 方案取舍 → 资源风险 → 决策请求 | 经营/财务/效率指标、标杆对比 |
| `review` | 工作复盘 / 述职 | 上级、团队、协作方 | 目标 → 结果 → 亮点不足 → 归因 → 经验 → 下阶段举措 | 完成率、里程碑、案例、问题清单 |
| `training` | 教学培训 | 学员、教师、新员工 | 为什么学 → 概念 → 步骤演示 → 案例与易错点 → 练习小结 | 生活化案例、示范步骤、操作清单 |
| `pitch` | 商业路演 | 投资人、客户、合作伙伴 | 痛点机会 → 方案 → 商业模式 → 市场竞争 → 进展团队 → 诉求 | 市场空间、关键指标、客户验证 |
| `launch` | 产品发布 | 客户、用户、媒体 | 痛点 → 亮相 → 亮点 → 场景演示 → 价格与行动号召 | 场景演示、前后对比、用户证言 |
| `academic` | 学术答辩 / 课题汇报 | 评审专家、答辩委员会 | 背景问题 → 文献缺口 → 方法数据 → 结果验证 → 讨论 → 结论展望 | 实验数据、对照、图表、文献 |
| `proposal` | 项目立项 / 方案汇报 | 评审组、管理层、甲方 | 必要性 → 目标范围 → 方案路线 → 进度里程碑 → 预算资源 → 风险对策 → 收益 | 可行性分析、预算测算、风险清单 |
| `marketing` | 品牌宣讲 / 招商推介 | 客户、渠道商、公众 | 趋势机会 → 价值 → 差异化 → 案例见证 → 合作路径 | 用户案例、口碑证言、市场数据 |

- 大纲提示词通过 `describeDirection(id)` 注入七个维度：方向、目标受众、核心目的、语气风格、叙事结构、证据偏好、需要避免。
- 「AI 质检修复」与单页「AI 改写」通过 `directionLine(id)` 注入一行精简方向（如「内容方向：商业路演（受众：投资人…；语气：…）」），保证改稿不跑偏。
- 新增方向时必须同步：`content-directions.js` → `index.html` 选项 → `renderer.js` 的 `DIRECTION_HINTS` 提示文案；缺任何一处 `tests/content-directions.test.js` 会失败。

## 要点写法（会被解析器识别为专用版式）

| 写法 | 示例 | 版式 |
| --- | --- | --- |
| `数值\|说明`（2–4 条且每条都能解析） | `85%\|学生成绩提升`、`3.5倍 备课效率提升`、`120万+\|覆盖学习人次` | `stats` 数据卡 |
| `类别\|数值`（同单位可比较，≥2 条） | `课前备课\|85%`、`课后批改\|70%` | `chart` 原生条形图 + KEY INSIGHT |
| `第一阶段 …` / `Step 1 …`（≥2 步，≤5 步） | `第一阶段 试点验证：选取 2–3 个学科` | `steps` 步骤路线 |
| 时间前缀 + 冒号（2–5 条） | `2024年：完成单校试点`、`短期：先稳住基本盘` | `timeline_horizontal` 横向时间轴 |
| 「XX层：说明」（2–5 条，标题含架构/分层等） | `应用层：面向教师的课堂工具` | `layer_stack` 分层架构条带 |
| 「短标签：说明」（4–5 条，标签 ≤10 字） | `课堂：实时互动与即时反馈` | `bento_asymmetric` 非对称网格 |
| 标题含漏斗/转化/金字塔 + `类别\|数值` 单调 | `报名\|1000`、`面试\|420` | `funnel` 漏斗/金字塔阶梯 |
| `对象：说明`（恰好 2 条） | `传统备课：依赖个人经验` / `智能备课：自动生成教案` | `compare` 痛点/方案双栏 |
| 单条完整论断 | `人机协同正在成为教学新常态` | `statement` 金句页 |
| 2–3 条短要点 | `智能备课与课件生成` | `cards` 无框化卡片 |
| 其余（4 条以上或长句） | — | `bullets` 无框化列表 |

解析函数在 `src/main/slide-content.js`：

- `parseMetric(text)`：`数值|说明` 或「数值 + 空格 + 中文说明」；保留小数（`3.2倍`），不会被列表序号清洗误伤。
- `parseChartRow / parseChartSeries(items)`：`类别|数值`，要求同单位（`%`、`倍`、`万`、`个`、`人` 等）且至少 2 条，否则返回 `null` 退回其他版式。
- `splitStep / parseSteps(items)`：匹配 `第一阶段`、`Step 1`、`1.` 等前缀，拆出 `{ label, text }`。
- `parseCompare(page, items)`：恰好 2 条且都含 `：` / `:`。
- `splitPointPrefix(text)`：把「短前缀：说明」拆成 `{ prefix, separator, detail, hasPrefix }`（前缀 ≤14 字、非纯数字、排除 URL），供无框化卡片/列表加粗前缀。
- `parseTimeline / parseLayerStack / parseBento / parseFunnel`：分别识别时间轴、分层架构、非对称 Bento 与漏斗/金字塔版式（见 `selectContentLayout` 顺序）。
- `normalizeItems(items)`：去掉 `1.`、`(2)`、`三、`、`-` 等列表序号，保留 `3.2倍`、`01 现状`、`45%` 这类带数值的开头。
- `isSectionTitle(title)` / `sectionNumberFromTitle(title)` / `stripSectionPrefix(title)`：识别「第X部分」章节页并去掉前缀用于目录。
- `buildTocEntries(outline)`：从章节页生成目录条目；无章节页时回退为正文标题摘要。

## 讲者备注

- 大纲有 `notes` 时原样写入（`page.notes` 优先）。
- 否则 `buildFallbackNotes(page, items, index)` 根据页类型生成：
  - 封面：点明主题与一句话价值；
  - 目录：概述章节脉络；
  - 章节页：转场句 + 本章议题；
  - 数据 / 图表 / 步骤 / 对比：按 items 原文组织一段讲解；
  - 总结 / 行动页：总结核心结论 + 下一步行动号召；
  - 结尾页（程序自动追加的最后一页，标题 Thanks）：`结尾页：感谢聆听，欢迎交流与提问。`。
- `ppt-builder.attachNotes` 为每页（含封面、目录、总结页、结尾页）调用 `slide.addNotes(...)`，写入 `ppt/notesSlides/`。

## 质量取向

- 标题是「结论」而不是「主题名」：`智能备课成为教学新常态` 优于 `项目背景`。
- 标题下方固定有「内容主旨」框：`summary` 一句话说清本页核心判断；章节页主旨为本届核心议题，封面主旨为副标题，目录留空。
- 一页一个论点；内容页要点 3–5 条（至少 2 条），单条建议 14–36 字（最多 48 字；单条金句 ≤ 85 字且需较长完整判断）。
- 行动标题 ≤ 34 字；`summary` 建议 ≤ 45 字（质检阈值 50 字）；超长由 `slide-qa` 警告并建议精简。
- 禁止占位文本：`TODO`、`TBD`、`待补充`、`待完善`、`此处填写`、`请输入`、`示例文本`、`xxx`、`Lorem ipsum`。
- AI 返回内容一律先交由 `normalizeOutlinePlan`（`src/main/outline-schema.js`）归一化：缺字段补默认值、字符串 content 拆行、非法母题清空、超长截断、控制字符清除；无法解析或缺少 `outline` 时才回退到 `fallbackContent(topic, pages)`（封面 / 目录 / 第N部分 + `内容要点 N`，`visual: ''`），由 builder 把「第N部分」自动转成章节页。
- 质检警告可通过「AI 质检修复」（`repairContent`）只重写有问题的页面；修复提示词明确要求保持原有事实、不编造数据。
