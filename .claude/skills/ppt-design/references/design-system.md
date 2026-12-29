# 设计系统（design-system）

## Token 结构

`src/main/themes.js` 中 `buildTheme(id, raw)` 把 6 个原始色（`primary / secondary / accent / bg / text / subtext`）扩展为完整 token 集：

| Token | 作用 | 约束 |
| --- | --- | --- |
| `primary / secondary` | 主色 / 辅色，面板、标题装饰、图表主色 | — |
| `bg / surface / surfaceAlt / line` | 页面底色、卡片底色、浅色面板、分割线 | 由 `mixColors(bg, primary, …)` 派生 |
| `ink / muted` | 正文深墨色 / 次要文字 | `muted` 对 `bg` ≥ 4.5（AA） |
| `primaryText / secondaryText` | 用于浅底上的主色文字与大号数字 | 对 `bg` ≥ 3.0 |
| `onPrimary / onSecondary / onAccent` | 填充色块上的文字色 | 对对应填充色 ≥ 3.5 |
| `accentOnPrimary / accentOnLight` | 深色面板 / 浅色卡片上的装饰强调色 | 分别 ≥ 2.1 / ≥ 2.4 |
| `headerBg / text / subtext` | 兼容旧调用方的别名 | — |

所有版式只使用 `theme.<token>` 或 `mixColors` 派生色，禁止硬编码色值（`visual-art.js` 里的 `DEEPEST='#070B14'` 仅用于压暗插图背景）。

## 内置 19 主题与气质

| id | 名称 | 气质 / 适用场景 |
| --- | --- | --- |
| corporate | 企业蓝 | 通用商务、稳重可信，企业汇报与解决方案 |
| midnight | 午夜蓝 | 深邃理性、科技感强，战略规划与科技发布 |
| emerald | 翡翠绿 | 沉稳专业、带自然气息，可持续发展与公共事务 |
| forest | 森林绿 | 生态自然、健康稳健，环保、农业与教育 |
| minimal | 极简白 | 黑白极简、设计感强，创意、品牌与设计评审 |
| nordic | 北欧灰 | 冷静克制的高级灰，极简风格与建筑设计 |
| peach | 蜜桃粉 | 温暖亲和，消费、生活方式与用户洞察 |
| lavender | 薰衣草 | 柔和优雅、富有创意，品牌营销与文创 |
| gradient | 渐变炫彩 | 年轻活力、科技潮酷，互联网产品与发布会 |
| sunset | 日落橙 | 热情明亮、行动力强，营销动员与增长主题 |
| ocean | 海洋蓝 | 清新开阔、专业亲和，教育、医疗与公益 |
| coral | 珊瑚红 | 热烈醒目、能量感强，促销、警示与重点强调 |
| gold | 香槟金 | 典雅高端、庆典质感，年度汇报与品牌盛典 |
| burgundy | 勃艮第红 | 深沉典雅、有文化底蕴，高端品牌与文化主题 |
| slate | 石墨灰 | 冷峻克制、工程气质，技术与架构方案 |
| teal | 青碧色 | 清爽科技、专业灵动，产品与技术分享 |
| mango | 芒果黄 | 明快活力、温暖醒目，创意与年轻化主题 |
| violet | 紫罗兰 | 神秘优雅、想象力强，AI 与创意科技 |
| mint | 薄荷绿 | 清新健康、轻松友好，医疗健康与生活方式 |

主题气质同时维护在 `src/main/theme-guide.js`（`THEME_MOODS`），供 `buildThemePrompt` 注入 AI 主题推荐提示词：模型只返回 `{"themeId": "...", "reason": "..."}`，由 `parseThemePick` 校验 id 必须属于 `THEMES`，否则报错（前端静默忽略或提示）。

## 品牌色自定义主题

`createCustomTheme(primaryHex, name = '品牌定制')`（`themes.js`）：

- 校验 `#?[0-9a-fA-F]{6}`，不合法直接抛错「品牌色格式不正确…」。
- 派生规则：
  - `secondary = mixColors(primary, '0B1220', 0.68)`（压暗 32%）
  - `bg = mixColors('FFFFFF', primary, 0.975)`（极浅主色调底）
  - `subtext = mixColors(primary, '6B7280', 0.35)`（经 `ensureContrast` 拉到 4.5）
  - `accent = mixColors(primary, 'FFFFFF', 0.5)`（提亮 50%）
  - 其余全部经 `buildTheme` 的 `ensureContrast / pickOnColor`，因此任意品牌色都满足全部对比度门槛（`tests/slide-layouts.test.js` 覆盖）。
- 自定义主题**不进入** `THEMES`（内置数量恒为 19）；持久化在 `settings.customThemePrimary`，`get-themes` 在存在时追加 `{id:'custom', isCustom:true}`。
- `resolveTheme(themeId, customPrimary)`：`themeId === 'custom'` 且主色合法才生成，否则回退 `THEMES.corporate`；未知 id 同样回退 `corporate`。
- `buildPPT` 接收 `customPrimary`；若为空，IPC 层用 `settings.get('customThemePrimary')` 兜底。本地配图同样通过 `resolveTheme` 取色，保证插图与页面同色系。

## 版式与字号

`selectContentLayout(page, items, hasImage)` 顺序（结构化数据页不被配图覆盖）：

1. `section`：单条以内且标题是「第X部分…」（章节页始终用转场版式，不被配图覆盖）
2. `stats`：2–4 条且全部能解析为 `数值|说明`（排除时间线）
3. `chart / line / pie / funnel`：`parseChartSeries` 命中；标题含「漏斗/转化/金字塔/阶梯」且数值单调时走 `funnel`（漏斗/金字塔阶梯），否则标题含趋势/走势/变化/增长 → 折线，含占比/构成/分布/份额 → 饼图，其余条形图
4. `table`：`|` 分隔且列数一致的多行文本 → 原生表格
5. `steps`：`parseSteps` 命中
6. `timeline_horizontal`：2–5 条前缀均为年份/季度/阶段（`2024年`、`Q1`、`短期` 等）+ 冒号
7. `layer_stack`：2–5 条前缀 ≤10 字且标题含「架构/分层/层级/体系/技术栈」或前缀以「层/layer」结尾
8. `bento_asymmetric`：4–5 条短标签前缀（≤10 字）要点 → 左侧主色大卡 + 右侧小卡网格
9. `compare`：双栏对比 + VS 圆标，左「痛点 · 现状」虚线灰卡 / 右「方案 · 收益」主题色高亮卡
10. `image`：该页有配图且为普通文案页 → 左文右图，图片按内在比例 `cover` 居中裁切；无 `summary` 时用 `bleed` 破框变体（图片满出血 + 半透明大序号）；`supportsImageLayout` 仅对 `statement / cards / bullets` 返回 true
11. `statement`：单条金句
12. `cards`：2–3 条短要点（无框化：短彩条 + 列间发丝线 + 大序号，要点前缀加粗）
13. `bullets`：其余（无框化：纯数字列 + 行间发丝线，要点前缀加粗）

封面按标题哈希确定性选取 `split / bleed / band` 三种海报级构图（有封面配图时强制 `split`）；`contrast` 门槛不受影响。

文本度量在 `slide-kit.js`：`charWidthEm / estimateTextLines / estimateTextHeight / fitFontSize`（CJK 近似 1em 宽，拉丁约 0.55em）；`fitFontSize` 在给定框内按步长缩小字号但不低于 `minSize`，宁可小字也不溢出。

> 无生图风格体系（Bento / 瑞士极简 / 咨询风 / 暗黑科技）、版式节奏与微排版升级方案见 `../../ppt-design-architect/SKILL.md`。
