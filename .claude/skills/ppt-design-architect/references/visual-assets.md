# 无生图视觉素材策略（visual-assets）

> 不使用 AI 生图模型时，视觉画面仍需「图」与「图形语言」打破纯文字枯燥感。
> 本文件约定四类无生图素材：矢量图标矩阵、可选在线图库、受约束 SVG 信息图、几何装饰纹理；所有能力都必须有离线回退。

## 1. 矢量图标矩阵（Iconify 同风格离线子集）

**原则**：不要在文字前放干巴巴的黑点 `•`；为每个观点匹配同一风格的线性 SVG 图标，全篇线宽、圆角、网格一致。

**风格约束**

- 网格：`viewBox="0 0 24 24"`；线宽 `stroke-width="1.75"`；线帽 `round`；线连接 `round`；`fill="none"`；`currentColor` 着色（由主题 token 注入）。
- 来源与许可：只挑选 Lucide / Phosphor / Carbon 同类风格（MIT / ISC / Apache-2.0）的手写子集，随项目内置并保留许可声明文件，不引入整套图标包依赖。
- 规模建议：首期 40–60 个高频商务 / 技术图标（趋势、目标、团队、数据、流程、安全、时间、成长、协作、洞察、架构、风险、机会、行动等），按关键词表确定性匹配。

**匹配与回退**

- 每条要点可选带上 `icon` 字段（如 `"icon": "lucide:shield-check"`）；运行时以 `关键词 → icon id` 表匹配，匹配不到使用版式默认图标（如 `lucide:check-circle`），绝不显示空白占位。
- 同一页图标统一取自同一风格；不要一页混用线性图标与面性图标。

**两端渲染**

- 预览端（`src/preview-render.js`）：直接内联 SVG，颜色用 `currentColor` / CSS 变量，随主题变化。
- PPTX 端（`src/main/slide-layouts.js`）：`pptxgenjs` 对 SVG 支持有限，复用隐藏 Chromium 窗口（`visual-renderer.js` 的 `captureHtml`）把 SVG 渲染为 2x 透明 PNG（如 64×64 或 96×96），再 `slide.addImage`；可按 `(iconId + color + size)` 缓存栅格结果，避免逐页重复渲染。
- 图标不得替代行动标题与结论文字；小图标高度建议 20–28px（PPT 约 0.22–0.3 英寸）。

**CreatePPT 代码落点**

- 新增 `src/main/icon-library.js`：`ICONS`（id → path 数据）、`matchIcon(text)`、`renderIconSvg(id, color)`、`listIconGuides()`。
- 大纲提示词（`ai-service.js`）注入图标目录说明；`outline-schema.js` 校验 `icon` 属于合法目录。
- `src/image-prompt.js` 与本地矢量母题保留；图标不取代配图，只服务要点 / 卡片 / 指标等文字容器。

## 2. 在线图库 API（Unsplash / Pexels，可选、默认关闭）

**定位**：为需要「真实摄影感」的页面提供高清无版权照片；属于**可选增强**，默认关闭，不破坏离线可用与零密钥默认体验。

**流程**

1. **关键词提取**：大纲阶段让模型为可配图页面输出 `image_query`（2–3 个英文摄影关键词，如 `modern data center, server racks, blue light`）。字段先预留，接入图库时直接使用；没有该字段时从标题 / 要点关键词映射。
2. **调用图库**：用户在设置中填入图库 API Key（Unsplash / Pexels 各自独立）并显式开启后，主进程请求搜索接口，取回 1–2 张候选图 URL。
3. **本地下载与缓存**：下载到本地缓存目录（按 `query + 主题` 做 key，命中直接复用）；下载失败 / 超时 / 限额用尽时回退本地矢量母题，不得阻塞整批生成。
4. **统一色调处理**：
   - 暗角渐变蒙版（Gradient Overlay）：`linear-gradient(180deg, rgba(bg,0.1), rgba(bg,0.75))` 保证叠字对比度；
   - 双色调滤镜（Duotone）：把照片映射到 `theme.primary` 与 `theme.bg` 之间，让不同来源照片强制统一到同一主题色系；
   - 处理优先用本地离屏 Canvas / CSS filter 完成，不引入 sharp 等重依赖。
5. **许可与署名**：遵守 Unsplash / Pexels 许可（一般无需署名但需保留来源元数据），在 `imageMeta` 中记录 `provider` 与 `photoId / photographer`，便于追溯。

**CreatePPT 代码落点**

- 新增主进程 `photo-library.js`（搜索、下载、缓存、双色调编码）；IPC 增加 `fetch-stock-photo`，并在设置页新增「在线图库」可选分区（默认关）。
- `generatedImageMeta` 扩展 `provider: 'stock'`；`image-localizer.js` 的本地化思路可复用（最长边限制 + JPEG 编码）。
- 云端生图（`images/generations`）与在线图库是两条独立链路：云端生图失败时仍回退本地母题，图库失败时也回退本地母题。

## 3. LLM 受约束 SVG / HTML 信息图

**定位**：架构图、流程图、时间轴、数据对比优先用代码生成 SVG / HTML+CSS，而非让生图模型画图——**代码渲染的文字 100% 锐利且零错字**。

**约束**

- 输出必须是确定性模板 + 结构化数据，而不是让模型自由写 `<svg>` 坐标：模型只填槽位（层次名、节点、数值、方向），坐标由本地模板计算。
- 若确实接受模型输出 SVG：必须做白名单清洗（仅允许 `svg / g / path / rect / circle / line / polyline / text` 等基础标签，禁止 `script`、`foreignObject`、外部 `href`、事件属性），限制画布尺寸与节点数量，渲染失败时回退到对应基础版式。
- 渲染：Electron 隐藏窗口 `captureHtml` 或离屏 Canvas 输出 2x PNG；预览端直接内联 SVG。
- 禁止的做法：引入 `satori` / `@resvg/resvg-js` 等新渲染依赖、或把整页截图作为 PPTX 主路径（会放弃可编辑文本与演讲备注）。

**CreatePPT 代码落点**

- 现有 `layer_stack` / `before_after` / `timeline_horizontal` 等版式用 `pptxgenjs` 原生形状实现，保持可编辑；需要复杂图形（漏斗、辐射）时优先原生形状近似，SVG 只用于装饰或真正无法原生表达的局部。
- 装饰与背景层可走预生成纹理底图（`export-service` 已有隐藏窗口渲染能力）。

## 4. 几何装饰与背景纹理（消除「毛坯房」感）

**定位**：即使一页没有照片和图标，也通过低透明度几何层建立氛围。

- **点阵网格（Dot Grid）**：周期性小圆点，透明度 3%–8%，放置在页面角落或内容区空白侧，避开文字区域。
- **径向光晕（Radial Glow）**：大号圆形 `radial-gradient` / 透明椭圆，与 `theme.accent` / `theme.secondary` 联动；`dark_tech` 风格放在右上或底部中心，透明度 10%–15%。
- **超大半透明序号**：`01 / 02 / 03`，字号 96–120px，透明度 6%，垫在文字后方作为背景锚点。
- **细分割线组**：`1px` 横竖线构成瑞士风网格，颜色 `theme.line`。

**两端一致**

- 预览端：CSS `background-image: radial-gradient(...)` 或内联 SVG。
- PPTX 端：原生透明形状（椭圆 + 细线）或预生成 PNG 纹理底图；透明度、位置由与预览相同的描述符字段驱动。
- 约束：装饰层永远位于内容下层，不得穿过文字；每页装饰种类不超过 1 种主纹理 + 1 个强调形状。

## 5. 素材选择决策顺序（无生图）

```
该页内容形态
├─ 数据 / 指标 / 图表 / 表格 → 原生数据版式（大数字锚点 + 图表，不配图）
├─ 流程 / 对比 / 架构 / 时间轴 → 语义结构版式（SVG 或原生形状，不配图）
├─ 需要摄影感的亮点 / 案例页
│   ├─ 在线图库已开启且有命中 → 图库照片 + 双色调 / 渐变蒙版
│   └─ 否则 → 本地矢量母题插画（visual-art.js）
└─ 纯文字页 → 图标 + 半透明序号 / 点阵纹理 + 无框化排版
```

## 6. 红线

- 不引入 Playwright / Puppeteer / sharp / satori 等重依赖；不引入整套 Iconify 运行时包。
- 不默认发起任何在线图库 / 图标 API 请求；所有联网能力必须是用户显式开启的可选项，并有本地回退。
- 不使用 AI 生图模型作为默认路径；云端生图仅为现有可选开关，且失败不阻塞整批生成。
- 素材颜色必须服从当前主题 token 与对比度门槛，不允许素材自带色破坏 60-30-10 配色法则。
