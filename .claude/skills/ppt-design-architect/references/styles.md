# 四套代码渲染风格（styles）

> 适用于「不使用 AI 生图、完全靠 HTML/CSS + Flexbox/Grid + SVG 渲染」的幻灯片管线。
> 四套风格共享同一套 Design Token 结构：同一版式结构（三列对比、左文右图、Bento 网格）只需切换一套 Token，即可在四种风格间无缝切换。

## 0. Design Token 结构（JSON Schema）

```json
{
  "theme_id": "bento_light",
  "colors": {
    "bg": "#F5F7FA",
    "surface": "#FFFFFF",
    "surface_alt": "#EEF2F7",
    "border": "#E2E8F0",
    "text_primary": "#0F172A",
    "text_secondary": "#64748B",
    "accent": "#2563EB",
    "accent_secondary": "#0F172A",
    "on_accent": "#FFFFFF",
    "danger": "#C8102E",
    "success": "#00875A"
  },
  "shape": {
    "radius": "16px",
    "radius_small": "10px",
    "card_border_width": "1px",
    "accent_bar": "4px",
    "shadow": "0 2px 12px rgba(15, 23, 42, 0.04)"
  },
  "typography": {
    "font_cjk": "HarmonyOS Sans, Source Han Sans SC, Microsoft YaHei, sans-serif",
    "font_num": "Inter, JetBrains Mono, sans-serif",
    "title_size": "32px",
    "title_weight": "700",
    "title_line_height": "1.2",
    "title_letter_spacing": "-0.02em",
    "body_size": "15px",
    "body_weight": "400",
    "body_line_height": "1.6",
    "caption_size": "12px",
    "kpi_size": "56px"
  },
  "space": {
    "slide_padding": "48px",
    "module_gap": "24px",
    "section_gap": "48px",
    "whitespace_ratio": "0.25~0.35"
  }
}
```

CSS Variables 注入约定（模板只读变量，不写死色值）：

```css
.slide[data-theme="bento_light"] {
  --bg: #F5F7FA;
  --surface: #FFFFFF;
  --border: #E2E8F0;
  --text: #0F172A;
  --text-2: #64748B;
  --accent: #2563EB;
  --radius: 16px;
  --shadow: 0 2px 12px rgba(15, 23, 42, 0.04);
  background: var(--bg);
  color: var(--text);
  padding: 48px;
  display: grid;
  grid-template-rows: auto 1fr auto;
  gap: 24px;
}
.num { font-variant-numeric: tabular-nums; font-family: "Inter", "JetBrains Mono", sans-serif; }
```

通用约束：

- 对比度：正文 / 辅字对底色 ≥ 4.5，大号数字 ≥ 3，填充色块上的文字 ≥ 3.5；不达标时同色系加深 / 提亮，不换色系。
- 一页只用一个强调色（Tone-on-Tone 可加同色系浅底）；警示色只用于真正的风险 / 对比项。
- 中文行高 1.5–1.6，英文 / 数字标题行高 1.1–1.2 并收紧字距（`letter-spacing: -0.02em`）。
- 所有 KPI / 表格数字使用 `font-variant-numeric: tabular-nums`。
- 16:9 画布逻辑尺寸建议按 1280×720 设计（与导出 PNG 一致），`px` 字号即对应屏幕像素，换算到 PPT `pt` 约 ×0.75。

## 1. Bento Grid（便当盒网格风）

- **参考对标**：Apple 发布会特性页、Linear、Vercel。
- **适用场景**：产品功能介绍、技术架构拆解、多维度亮点汇总。
- **视觉特征**：将 16:9 画布划分为大小不等的圆角矩形模块（1 大主卡 + 2–4 小副卡，或 2×2 非对称），天然契合 CSS Grid，无需插画即可饱满。

**配色（浅色版）**

| Token | 色值 | 用途 |
| --- | --- | --- |
| bg | `#F5F7FA` | 画布底色（极浅冷灰） |
| surface | `#FFFFFF` | 卡片底色 |
| border | `#E2E8F0` | 1px 极细描边 |
| text_primary | `#0F172A` | 标题 / 主文字 |
| text_secondary | `#64748B` | 卡片说明 |
| accent | `#2563EB` 或 `#0F172A` | 数字 / 图标 / 高亮 |

**关键 CSS 规则**

```css
.bento {
  display: grid;
  grid-template-columns: 1.6fr 1fr 1fr;
  grid-template-rows: 1fr 1fr;
  gap: 20px;
}
.bento .card {
  background: #FFFFFF;
  border: 1px solid #E2E8F0;
  border-radius: 16px; /* 或 20px，全篇统一 */
  box-shadow: 0 2px 12px rgba(15, 23, 42, 0.04);
  padding: 24px 28px;
}
.bento .card.hero { grid-row: span 2; } /* 大主卡：48–64px 数字或小 SVG 折线 / 图标 */
```

- 大主卡：放超大号数字（48–64px）或简单 SVG 折线 / 图标作为视觉锚点。
- 小卡片：严格控制在「标题 + 1–2 行短句」；卡片内边距 ≥ 24px，卡片间距 20px。
- 全篇圆角统一（16px 或 20px），禁止混用。

## 2. Swiss Style（瑞士国际主义 / 极简杂志风）

- **参考对标**：Stripe 文档、现代建筑 / 设计画册。
- **适用场景**：品牌理念、战略规划、方法论阐述、高端提案。
- **视觉特征**：抛弃卡片与阴影，靠极致留白（≥ 35%）、锐利直角、精准分割线与强烈字号对比建立高级感。

**配色**

| Token | 色值 | 用途 |
| --- | --- | --- |
| bg | `#FAFAFA` 或 `#FFFFFF` | 暖米白画布 |
| text_primary | `#111111` | 主文字（纯黑 / 极深灰） |
| text_secondary | `#666666` | 辅助文字 |
| border | `#111111` / `#D4D4D4` | 1px 横竖分割线 |
| accent | 仅选一种：`#002FA7` 克莱因蓝 / `#FF4F00` 爱马仕橙 / `#0F4C3A` 深墨绿 | 序号与局部重点 |

**关键 CSS 规则**

```css
.swiss { border-radius: 0 !important; box-shadow: none !important; }
.swiss .rule { border-top: 1px solid #111111; }
.swiss .num { font-size: 120px; font-weight: 800; line-height: 1; color: var(--accent); }
.swiss .title { font-size: 40px; font-weight: 800; line-height: 1.15; letter-spacing: -0.02em; }
.swiss .body { font-size: 15px; line-height: 1.65; color: #111111; }
```

- 全局 `border-radius: 0`，去掉所有 `box-shadow`。
- 大量使用 `1px solid #111111` 或 `#D4D4D4` 的横竖分割线替代框体。
- 标题与正文拉大反差（40px 特粗 vs 14–15px 常规）；左侧放巨大序号（`01`、`02`、`03`），右侧放精简内容。
- 留白 ≥ 35%，强调色只用于序号与小面积重点，不做大色块铺底。

## 3. Executive Consulting（顶级咨询公司风）

- **参考对标**：麦肯锡（McKinsey）、BCG、贝恩报告。
- **适用场景**：企业级方案汇报、数据分析报告、IT / 运维规划、商业复盘。
- **视觉特征**：信息密度较高，但强调「一眼看懂结论」的结构化阅读顺序；适合表格、原生图表与流程步骤条。

**配色**

| Token | 色值 | 用途 |
| --- | --- | --- |
| bg | `#FFFFFF` | 画布底色 |
| primary | `#003366` | 深海蓝 / 藏青主色 |
| surface_alt | `#E8EEF5` | 浅灰蓝，表头 / 高亮列背景 |
| text_primary | `#1E293B` | 主文字 |
| text_secondary | `#475569` | 辅助说明 |
| danger | `#C8102E` | 警示 / 对比色 |
| success | `#00875A` | 稳重绿（正向对比） |

**关键 CSS 规则**

```css
.consulting { background: #FFFFFF; color: #1E293B; display: grid; grid-template-rows: auto 1fr auto; }
.consulting .action-title { font-size: 28px; font-weight: 800; color: #003366; }
.consulting .action-title::after { content: ""; display: block; margin-top: 10px; border-top: 2px solid #003366; }
.consulting .module { border-top: 4px solid #003366; padding-top: 16px; } /* 顶部粗彩条区分并列模块 */
.consulting .kpi { border-left: 3px solid #003366; padding-left: 16px; }
.consulting .kpi strong { font-size: 44px; font-weight: 800; font-variant-numeric: tabular-nums; }
.consulting footer { border-top: 1px solid #CBD5E1; font-size: 11px; color: #475569; }
```

- **固定三段式骨架**：顶部结论型标题（Action Title）+ 细横线；中部主内容区（左右分栏或 3–4 列对比）；底部极细页脚（来源 / 页码）。
- 并列模块用顶部粗彩条（`4px`）区分；KPI 统一做成带左边线的高亮块，数字放大加粗。
- 表格表头 / 高亮列使用 `#E8EEF5` 浅底，禁止斑马纹过重。
- 允许更高的信息密度（上限可放宽到 150 字），但行动标题与页脚必须存在。

## 4. Dark Tech Keynote（暗黑极客 / 发布会风）

- **参考对标**：OpenAI、NVIDIA、GitHub Universe。
- **适用场景**：技术演示、AI / 开发工具介绍、年度总结、路演 Keynote。
- **视觉特征**：深色底 + 低透明度径向渐变光晕 + 半透明玻璃卡片，以极低代码成本营造大片感。

**配色**

| Token | 色值 | 用途 |
| --- | --- | --- |
| bg | `#090D16` | 深曜石黑蓝画布 |
| surface | `rgba(255, 255, 255, 0.04)` | 微透玻璃卡片 |
| border | `rgba(255, 255, 255, 0.1)` | 卡片描边 |
| text_primary | `#F8FAFC` | 主文字 |
| text_secondary | `#94A3B8` | 辅助文字 |
| accent | `#38BDF8` 电光青 / `#818CF8` 霓虹靛紫 | 高亮 / 数字 / 线条 |

**关键 CSS 规则**

```css
.dark-tech {
  background:
    radial-gradient(60% 70% at 85% 10%, rgba(56, 189, 248, 0.14), transparent 60%),
    radial-gradient(50% 60% at 15% 95%, rgba(129, 140, 248, 0.10), transparent 65%),
    #090D16;
  color: #F8FAFC;
}
.dark-tech .glass {
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 16px;
  backdrop-filter: blur(12px);
}
```

- 在画布右上角或底部中心铺 10%–15% 透明度的 `radial-gradient` 彩色光晕作为氛围。
- 卡片：微透玻璃底 + `1px solid rgba(255,255,255,0.1)` 描边 + 轻微毛玻璃；不要重投影。
- **严禁一页堆砌超过 80 个汉字**；适合「一句大金句 + 3 个短词亮点」；正文辅助字 `#94A3B8` 对底色对比度需 ≥ 4.5（深底下可提到 `#A8B6C9` 以上）。

## 5. 风格选型速查

| 场景 | 首选 | 备选 |
| --- | --- | --- |
| 产品发布 / 功能矩阵 / 技术分享 | `bento_light` | `dark_tech` |
| 战略 / 方法论 / 品牌理念 / 高端提案 | `swiss_minimal` | `executive_consulting` |
| 企业汇报 / 数据分析 / 复盘 / 方案评审 | `executive_consulting` | `swiss_minimal` |
| 发布会 Keynote / AI / 路演 / 年度大会 | `dark_tech` | `bento_light` |

## 6. 与 CreatePPT 运行时的对应关系

- CreatePPT 现有 19 套内置主题（`src/main/themes.js` 的 `THEMES`）是**配色令牌**层；上述四套是**风格体系**（令牌 + 形状 + 排版 + 版式语法）。落地时新增风格应走独立模块，不破坏内置 19 主题的测试断言。
- 运行时所有颜色仍须由 `resolveTheme` 派生并通过 `ensureContrast / pickOnColor` 门槛；`styles.md` 中的色值作为目标气质与默认值，不直接绕过对比度校验。
- `dark_tech` 需要深色页面底：当前 `renderCover / renderSection / renderClosing` 已有整块深色面板，若要扩展为整页深底，必须同时调整 `preview-render.js` 与 `slide-kit` 的文字 / 卡片 token，禁止只改一侧。
