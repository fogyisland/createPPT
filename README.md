# Booming AI PPT 生成器

桌面端 AI 演示文稿工作台。输入主题（可选上传参考资料、选择内容方向与主题配色），AI 产出结构化大纲与演讲备注，配合可逐页编辑的 **16:9 实时预览**、**双引擎配图**（完全离线的本地矢量插画 / 云端 AI 生图），最后导出自带版式的 `.pptx`、PDF 文档或逐页 PNG 图片。

> 项目主页：<https://github.com/fogyisland/createPPT> · 作者：fogyisland
> 如果觉得这个项目有用，欢迎 Star 支持一下 ⭐

## 目录

- [功能矩阵](#功能矩阵)
- [它和常见方案有什么不同](#它和常见方案有什么不同)
- [快速开始](#快速开始)
- [界面截图](#界面截图)
- [使用流程](#使用流程)
- [配置项](#配置项)
- [主题系统](#主题系统)
- [项目结构](#项目结构)
- [质量保障](#质量保障)
- [开发与测试](#开发与测试)
- [打包与发布](#打包与发布)
- [已知限制](#已知限制)
- [路线图](#路线图)
- [许可](#许可)

## 功能矩阵

| 环节 | 能力 | 说明 |
| --- | --- | --- |
| 内容生成 | AI 大纲 | 按页数生成标题 / 内容主旨 / 要点 / 演讲备注，兼容任意 OpenAI Chat Completions 协议端点 |
| | 内容方向 | 9 种使用场景（自动匹配 / 商务汇报 / 产品发布 / 培训教学 / 学术答辩 / 融资路演 / 销售提案 / 内部复盘 / 活动分享），决定受众、语气与叙事结构 |
| | 内容语言 | 跟随主题自动判断中 / 英，或强制简体中文 / English；同时决定正文、目录、图表标签与结尾页（Thanks）语言 |
| | 参考资料 | 上传 `.docx` / `.pptx` / `.pdf`，本地解析为文本后注入生成提示词（只用于首次大纲生成，密钥与文件不离开本机） |
| | 结构兜底 | 提示词约束 + `outline-schema.js` 确定性归一化 + `json-repair.js` 修复截断 JSON，模型输出抖动也能落成合法大纲；无法恢复时报错并说明原因（不再伪造占位大纲） |
| | 推理模型兼容 | 默认向网关发送 `reasoning_effort: "none"` 关闭模型思考（设置「思考强度」可切换 `minimal / low / medium / high / default`），避免 `max_tokens` 被思考 token 占满；网关以 400/422 拒绝该字段时自动去掉重试，仍遇到思考占满则把 `max_tokens` 提到 12000 以上重试并提示调大 Max Tokens |
| 编辑 | 实时预览 | 每页左侧编辑字段、右侧 16:9 实时预览，复用与导出一致的版式描述符 |
| | 单页 AI 改稿 | 对任意一页输入修改要求，整页重写并可重绘配图 |
| | AI 质检修复 | `slide-qa.js` 检查占位文本、超长标题、要点数量等，只重写有问题的页面 |
| | 大纲增删改 | 新增页、删除页、上移 / 下移、复制页（封面与目录锁定为不可移动 / 删除） |
| | 草稿自动保存 | 编辑过程自动写入本地 `draft.json`，重启应用后可恢复 |
| | 大纲导入导出 | 大纲以 JSON / Markdown 导入导出 |
| 配图 | 本地生图（默认） | 内置 14 个编辑级矢量插画母题，Electron 自带 Chromium 离屏 `capturePage` 输出 JPEG，完全离线、无需生图 API 与密钥；画布固定 5:6 竖版，与所有插画框同比例，导出不会被裁切；切换主题自动按新配色重绘本地配图，单页重绘自动避开相邻页已用母题 |
| | 跨页多样性 | 母题按页面文案（无文案页按 PPT 主题）自动匹配；相邻页不共用母题、不共用构图版式（居中 / 左置 / 右置 / 下沉轮转）；整套演示锁定一个渲染家族（主风格 + 点缀风格），保证「一套 PPT 一个视觉语言」；页面里的数字会直接画成柱状 / 条形插画，图内不重复正文文字；封面与目录页为海报式氛围构图；图标徽章位置与形状随版式变化；封面除球体外还有天际线变体 |
| | 云端 AI 生图 | 调用支持 OpenAI `images/generations` 的生图服务，可与模型服务共用或独立配置；竖版画幅参数自动降级、瞬时错误重试、3 路并发；返回的远程图片下载并转存为本地 JPEG（居中裁到 5:6 统一画幅，主体不被裁掉）；401 / 403 / 400 / 422 立即中止整批 |
| | 配图管理 | 仅「图文 / 卡片 / 要点 / 封底类」页面生成配图，指标 / 图表 / 表格 / 流程 / 对比 / 时间线 / 分层 / 漏斗 / 多维要点 / 章节页自动保留数据版式；文案或主题变化后标记「已过期」，「补齐缺图」只补未配图页面 |
| 导出 | PowerPoint | PptxGenJS 原生生成，16 种内容自适应版式（含条形 / 折线 / 饼图 / 漏斗金字塔 / 时间线 / 分层架构 / 非对称 Bento / 原生表格）+ 封面 3 变体 + 配色令牌 + 演讲备注 |
| | PDF / PNG | 复用同一套 16:9 预览 HTML：PDF 逐页 `printToPDF`，PNG 逐页 `capturePage`（1280×720） |
| 主题 | 19 套内置主题 | 每套含完整色彩令牌（surface / line / muted / on-color / decorative accent），由对比度计算派生，可读性有硬门槛 |
| | 品牌主色 | 输入 6 位十六进制主色即时派生自定义主题，同时驱动本地配图配色 |
| | 智能推荐 | 按主题关键词推荐最合适的主题 |
| | 行业模板 | 6 套内置行业模板（咨询 / 复盘 / 培训 / 路演 / 发布 / 学术），一键套用配色、内容方向与建议页数；支持从 `.pptx` 提取主题色与字体生成品牌定制主题 |
| 体验 | 界面 | 启动 Splash 画面（「Booming AI PPT 生成器 · 你的最佳工作助手」，主界面就绪后自动切换）；首页 / 设置 / 关于三个标签页；首页与关于页带有 Star 提示与打赏入口 |
| | 离线可用 | Bootstrap 等前端资源随项目打包，无外网 CDN 依赖 |
| | 发布工程 | 单实例锁、窗口位置与大小记忆、`userData/logs/main.log` 文件日志、打包版自动更新（GitHub Releases）、Windows NSIS 安装包 + Portable 绿色单文件 exe、`Up/` 绿色启动入口、macOS / Linux 打包配置 |

## 它和常见方案有什么不同

- **作品即预览**：屏幕上的 16:9 预览、PDF / PNG 导出与 `.pptx` 共用同一份版式描述符和内容解析（条形 / 折线 / 饼图 / 漏斗金字塔 / 表格 / 指标 / 步骤 / 对比 / 时间线 / 分层 / 非对称 Bento / 章节判定），避免"预览一套、导出另一套"。
- **默认零成本配图**：不填任何生图密钥也能得到配色协调的矢量插画；需要写实 / 创意画面时再切到云端生图。
- **桌面端、本地优先**：API Key 用 Electron `safeStorage` 加密保存；参考资料解析、配图渲染、PDF / PNG 导出都在本机完成，不依赖外部渲染服务或浏览器插件。
- **对模型输出不信任**：提示词、JSON 修复、字段归一化、内容质检四层防线，配合统一比对词表，让不同网关的模型都能产出可用的结果。

## 快速开始

```bash
# 1. 安装依赖
npm install

# 2. 启动开发模式
npm start

# 3. 运行质量检查
npm run lint && npm test
```

启动后：

1. 在「设置」中填写模型服务的 API Endpoint / 模型 / API Key（也可从可用模型列表中选择）
2. 回到「创建 PPT」，输入主题，可选选择场景模板（自动套用配色、内容方向与页数）、上传参考资料、调整内容方向 / 内容语言 / 配色主题与页数
3. 点击「生成内容」（没有 API Key 时可点「跳过 AI，直接生成基础大纲」）
4. 在「大纲与编辑」中逐页修改、增删 / 调整顺序，实时预览效果；可对单页发起 AI 改写
5. 点击「生成配图」（默认本地生图），再点击「生成 PPT」导出 `.pptx`
6. 需要其他格式时，点击「导出 PDF」或「导出 PNG」（PNG 按所选文件名所在文件夹逐页输出）

> 启动时会显示启动画面（Booming AI PPT 生成器 · 你的最佳工作助手），主界面就绪后自动进入。

## 界面截图

> 由 `npx electron scripts/capture-screenshots.cjs` 从真实运行的应用生成，改动界面后重新执行即可刷新。

| 创建演示文稿 | 大纲与编辑（16:9 实时预览） |
| --- | --- |
| ![创建演示文稿](docs/screenshots/home.png) | ![大纲与编辑](docs/screenshots/editor.png) |

| 设置 | 关于 |
| --- | --- |
| ![设置](docs/screenshots/settings.png) | ![关于](docs/screenshots/about.png) |

| 帮助（完整操作指南） |
| --- |
| ![帮助](docs/screenshots/help.png) |

## 使用流程

```
主题 / 参考资料 / 内容方向 / 主题 / 页数
        │
        ▼
   AI 生成大纲（四层结构兜底）
        │
        ▼
   大纲与编辑：实时预览 + 单页 AI 改稿 + 质检修复 + 增删排序
        │
        ├── 本地生图 / 云端 AI 生图
        ▼
  导出：.pptx  /  PDF  /  逐页 PNG
```

## 配置项

设置面板支持的字段（均存于 Electron `userData` 目录下的 `settings.json`）：

| 字段 | 用途 |
| --- | --- |
| `apiEndpoint` | 文本生成 API 地址 |
| `modelName` | 文本模型名 |
| `apiKey` | API 鉴权密钥（`safeStorage` 加密保存） |
| `temperature` | 采样温度（0–1） |
| `maxTokens` | 单次响应最大 token 数（界面默认 4000，上限 1000000） |
| `reasoningEffort` | 思考强度：`none`（关闭思考，默认）/ `minimal` / `low` / `medium` / `high` / `default`（不指定） |
| `outputPath` | 默认输出目录 |
| `contentDirection` | 内容方向 ID（默认 `auto` 自动匹配） |
| `outputLanguage` | 内容语言：`auto`（跟随主题自动判断，默认）/ `zh` / `en` |
| `templateId` | 最近套用的场景模板 ID（空表示不套用模板） |
| `imageProvider` | 配图方式：`local`（本地生图，默认）或 `cloud`（基于云端 AI 生图） |
| `imageConfigMode` | 云端生图配置方式：`shared`（与模型服务相同）或 `independent`（独立配置） |
| `imageApiEndpoint` | 独立模式下的生图 API 地址 |
| `imageApiKey` | 独立模式下的生图密钥（加密保存；留空沿用 `apiKey`） |
| `imageModel` | 图像模型名（云端生图必填，共用模式不沿用 `modelName`） |
| `customThemePrimary` | 品牌主色（6 位十六进制） |
| `customThemePalette` | 品牌主题扩展调色板（`secondary` / `bg` / `text` / `accent` / `font` / `numFont`，可从 `.pptx` 提取） |

> 默认端点指向兼容 OpenAI Chat Completions 的服务，可在设置面板改成任意兼容端点。
> 云端 AI 生图只请求 OpenAI `images/generations` 接口，不会把请求发往对话接口；只提供 `chat/completions` 的网关请使用「本地生图」。

## 主题系统

- 19 套内置主题：`corporate`、`midnight`、`emerald`、`forest`、`minimal`、`nordic`、`peach`、`lavender`、`gradient`、`sunset`、`ocean`、`coral`、`gold`、`burgundy`、`slate`、`teal`、`mango`、`violet`、`mint`。
- 每套主题在模块加载时由 `themes.js` 派生完整令牌，并强制满足可读性门槛：正文灰度对比度 muted ≥ 4.5、primaryText ≥ 3.0、onPrimary ≥ 3.5、accentOnPrimary ≥ 2.1、accentOnLight ≥ 2.4。
- 新增主题：在 `RAW_THEMES` 增加基础色板即可，其余令牌自动派生；`.claude/skills/ppt-design/` 中的设计规范是单一事实来源，改规则时需同步。
- 品牌定制：`createCustomTheme(primary, name, options)` 支持可选 `secondary / accent / bg / text / font / numFont` 覆盖，浅背景（亮度 ≥ 0.78）与高对比文本（≥ 7:1）才会被采纳，其余统一回落到对比度安全令牌。
- `.pptx` 主题提取：`templates.js` 复用自研 `zip-reader.js` 读取 `ppt/theme/theme1.xml`，将 `accent1 / accent2 / accent3 / lt1 / dk1` 与 minor latin 字体映射为调色板覆盖并持久化到 `customThemePalette`。
- 场景模板：6 套内置模板（`consulting` / `review` / `training` / `pitch` / `launch` / `academic`）是「主题 + 内容方向 + 建议页数」的预设组合，定义于 `src/main/templates.js`。

## 项目结构

```
.
├── main.js                    # Electron 主进程入口（单实例锁、Splash 与窗口创建、窗口状态、日志、自动更新）
├── preload.js                 # contextBridge：window.electronAPI
├── LICENSE                    # MIT
├── .github/workflows/ci.yml   # CI：npm ci + lint + test
├── src/
│   ├── index.html             # 主界面（创建 / 设置 / 关于）
│   ├── splash.html            # 启动 Splash 画面
│   ├── styles.css             # 基础层：重置、设计变量、应用外壳与共享面板
│   ├── styles-brief.css       # 左侧创建面板（主题 / 模板 / 方向 / 配色）
│   ├── styles-editor.css      # 右侧大纲编辑器与实时预览容器
│   ├── styles-settings.css    # 设置页与参考资料上传
│   ├── styles-about.css       # Star 提示、关于页、状态栏与响应式断点
│   ├── styles-help.css        # 帮助页：目录与指南排版
│   ├── styles-preview.css     # 16:9 预览：外壳与封面
│   ├── styles-slides.css      # 16:9 预览：目录 / 章节 / 声明 / 结尾 / 图文 / 指标卡
│   ├── styles-charts.css      # 16:9 预览：图表 / 表格 / 步骤 / 对比 / 卡片
│   ├── styles-decor.css       # 16:9 预览：海报变体 / 时间线 / 分层 / Bento / 漏斗 / 语义图示
│   ├── renderer.js            # 渲染层入口：日志桥接、元素引用与共享状态
│   ├── renderer-style.js      # 配图风格选择器（18 种风格与组合）
│   ├── renderer-settings.js   # 语言、内容方向与参考资料状态
│   ├── renderer-models.js     # 模型服务、模型列表、主题目录与模板
│   ├── renderer-images.js     # 配图引擎：本地 / 云端单页绘制与陈旧判定
│   ├── renderer-image-batch.js # 配图批量：整批生成、取消、重绘与换色重绘
│   ├── renderer-editor.js     # 大纲编辑器：回写字段、生成 PPTX、导出与草稿
│   ├── renderer-preview.js    # 16:9 实时预览描述符与编辑器页面渲染
│   ├── renderer-bootstrap.js  # 手动大纲与全局事件绑定
│   ├── help-content.js        # 帮助指南正文（HTML）
│   ├── renderer-help.js       # 帮助页：目录、跳转与定位
│   ├── preview-render.js      # 把版式描述符画成 16:9 HTML（预览 / 导出共用）
│   ├── export.html / export.css / export-render.js  # 导出渲染页（PDF / PNG）
│   ├── vendor/                # 离线资源（Bootstrap 等）
│   ├── assets/                # 应用图标
│   └── main/                  # 主进程模块
│       ├── ai-service.js      # 文本 / 生图 API、提示词、修复与重试
│       ├── outline-schema.js  # 大纲字段归一化
│       ├── json-repair.js     # 截断 JSON 修复
│       ├── slide-qa.js        # 内容质检
│       ├── slide-content.js   # 图表 / 折线 / 饼图 / 表格 / 指标 / 步骤 / 对比 / 章节 / 时间线 / 分层 / Bento / 漏斗解析
│       ├── slide-layouts.js   # 版式选择与基础版式（含封面 3 变体、图文 bleed）
│       ├── slide-layouts-extra.js # 条形 / 折线 / 饼图 / 表格 / 步骤 / 对比等扩展版式
│       ├── slide-layouts-semantic.js # 时间线 / 分层架构 / 非对称 Bento / 漏斗金字塔版式
│       ├── slide-kit.js       # 幻灯片基础绘制原语
│       ├── slide-preview.js   # 16:9 预览描述符（与 PPTX 共用判定）
│       ├── deck-labels.js     # 中 / 英版式标签字典、内容语言归一与自动识别
│       ├── themes.js          # 19 套主题、品牌调色板与对比度令牌派生
│       ├── templates.js       # 6 套场景模板 + .pptx 主题提取
│       ├── theme-guide.js     # 提示词用的主题说明
│       ├── visual-art.js      # 本地矢量插画引擎入口：选母题 / 选风格 / 组装 SVG
│       ├── visual-tokens.js   # 画布尺寸、母题与风格目录、哈希与文本工具
│       ├── visual-styles.js   # 风格选择与调色板
│       ├── visual-drawers.js  # 背景、边框与 12 个母题绘制器
│       ├── visual-renderer.js # 隐藏窗口 capturePage 输出 JPEG
│       ├── export-service.js  # 隐藏窗口导出 PDF / PNG
│       ├── ppt-builder.js     # PptxGenJS 封装
│       ├── outline-ops.js     # 大纲增删 / 复制 / 移动（渲染层与测试共用）
│       ├── draft-store.js     # 本地草稿 JSON 原子读写
│       ├── outline-io.js      # 大纲 JSON / Markdown 导入导出
│       ├── document-text.js / docx-text.js / pptx-text.js / pdf-text.js / zip-reader.js # 参考资料解析
│       ├── content-directions.js # 9 种内容方向
│       ├── settings-store.js  # 设置存储 + safeStorage
│       ├── logger.js          # 主进程文件日志（大小轮转）
│       ├── window-state.js    # 窗口位置 / 大小持久化与跨屏校正
│       ├── updater.js         # electron-updater 懒加载封装（仅打包版启用）
│       ├── log.js             # 主进程 / 渲染进程日志统一入口
│       ├── url-guard.js       # file:// URL 归一化与比对
│       ├── csp.js             # Content-Security-Policy 注入
│       └── ipc-handlers.js    # IPC 路由
├── docs/
│   ├── INTEGRATION.md         # 外部项目调研与集成接缝地图（含 Node 18 裁决表）
│   └── screenshots/           # README 界面截图（由 scripts/capture-screenshots.cjs 生成）
├── scripts/
│   ├── copy-to-up.py          # 质量门禁 + Up/ 部署包同步
│   └── smoke/                 # Electron 冒烟脚本（UI / 本地配图 / PDF·PNG 导出）
├── tests/                     # vitest 单元测试
├── .claude/skills/
│   ├── ppt-design/           # 运行时设计规范（单一事实来源）
│   └── ppt-design-architect/ # 无生图视觉规划规范（四套风格 Token / 版式节奏 / 图标与素材策略）
├── scripts/
│   ├── build-installer.cjs   # Windows 安装包构建（输出到项目之外，自动重试并清理）
│   ├── capture-screenshots.cjs # 生成 docs/screenshots/ 下的 README 界面截图
│   ├── copy-to-up.py         # 质量门禁 + 重建 Up/ 部署包
│   └── smoke/                # 4 个冒烟脚本（界面 / 编辑器 / 配图 / 导出）
└── legacy/                    # 早期 Python 原型（已归档，不参与构建）
```

## 质量保障

- `npm run lint`：ESLint 10 flat config，覆盖 `src/`、`tests/`、`scripts/`。
- `npm test`：vitest 单元测试，覆盖 AI 服务、内容方向、文档解析、主题 / 版式、质检、预览描述符、导出、PPTX 构建等。
- 冒烟脚本（需要本机 Electron，不访问外网、不读取 API Key）：

```bash
npx electron scripts/smoke/ui-smoke.cjs       # 界面、品牌、模板与语言控件、Star 提示、关于页
npx electron scripts/smoke/editor-smoke.cjs   # 草稿恢复、大纲增删 / 导入导出、单页重绘与取消
npx electron scripts/smoke/visual-smoke.cjs   # 本地配图母题全量渲染目检
npx electron scripts/smoke/export-smoke.cjs   # PDF / PNG 真实导出（校验文件头、页数与体积）
npx electron scripts/capture-screenshots.cjs  # 重新生成 docs/screenshots/ 下的 README 界面截图
```

- CI：`.github/workflows/ci.yml` 在 push / PR 时执行 `npm ci`、`npm run lint`、`npm test`。
- 构建：`npm run build:ppt` 走 `scripts/build-installer.cjs` —— 它把 electron-builder 的输出目录放在
  **项目之外**（系统临时目录），跑完再把产物拷回 `dist/` 并清掉临时目录。
  原因是构建期间会有几百 MB 的中间文件落盘，机器上的文件扫描器与云盘同步客户端会立刻锁住它们，
  导致构建以 EBUSY 失败、并在仓库里留下几百 MB 垃圾。脚本还会在锁未释放时自动重试。

## 开发与测试

```bash
npm test            # 单次运行
npm run test:watch  # 监听模式
npm run lint        # 代码检查
```

- `settings-store.js` 通过依赖注入暴露工厂，测试无需启动 Electron 或 mock 模块加载；源码为 CommonJS，测试为 ESM，vitest 直接混用。
- 版式自动匹配是启发式规则：数值+单位视为数据页，`标签|数值` 视为图表页（标题含趋势 / 走势 / 增长等画折线，含占比 / 构成 / 分布等画饼图，含漏斗 / 转化 / 金字塔 / 阶梯且数值单调画漏斗金字塔），`|` 分隔且列数一致的多行内容视为原生表格页，2–3 条短句视为卡片，单条长句视为金句页，步骤 / 时间线 / 分层架构 / 非对称 Bento / 对比 / 章节标题有专门判定；修改规则时请同步更新 `tests/slide-content.test.js`、`tests/slide-preview.test.js` 与 `.claude/skills/ppt-design/`。
- 版式文案（内容主旨、关键洞察、占比 / 极差标注、目录标题、结尾页（Thanks）等）统一由 `deck-labels.js` 提供中 / 英两套标签；`auto` 依据主题与标题里的 CJK 字符判断语言。
- 主进程日志写入 `userData/logs/main.log`（超过 2MB 轮转为 `main.log.old`），窗口状态写入 `userData/window-state.json`，均不包含 API Key。

## 打包与发布

```bash
npm run build        # 当前平台
npm run build:ppt    # Windows x64：NSIS 安装包 + Portable 绿色单文件 exe
npm run build:mac    # macOS dmg + zip（需在 macOS 上执行）
npm run build:linux  # Linux AppImage + deb（建议在 Linux 上执行）
```

产物输出到 `dist/`：Windows 下同时生成 NSIS 安装包、Portable 单文件 exe（内嵌 Electron 运行时，可拷走直接运行）以及 `dist/win-unpacked/` 绿色目录版（exe + 运行时资源，可直接双击 `Booming AI PPT 生成器.exe`）。`package.json` 的 `build.publish` 指向 GitHub Releases（`fogyisland/createPPT`），打包版启动后会经 `electron-updater` 自动检查更新（仅在 `app.isPackaged` 为真时启用，开发模式与测试环境完全跳过；可用环境变量 `CREATEPPT_DISABLE_UPDATER=1` 临时关闭）。当前仓库仅提供 Windows 图标，macOS / Linux 打包沿用 `build/icon.png` 自动转换。

运行时文件：单实例锁确保重复启动时聚焦已有窗口；关闭时保存窗口位置与大小（多屏断开后自动校正回可见区域）；主进程日志位于 `userData/logs/main.log`。

### 构建部署目录

```bash
python scripts/copy-to-up.py          # 质量门禁 + 同步 Up/
python scripts/copy-to-up.py --build  # 先重建安装包，再门禁 + 同步 Up/
```

脚本先在本机执行质量门禁（`npm run lint`、`npm test`），全部通过后才清空并重建 `Up/`，复制运行时文件（`main.js`、`preload.js`、`src/`、`build/`、`package.json`、`package-lock.json`、`README.md`、`LICENSE`），并把 `dist/` 里已构建的安装包（Portable / Setup）一并复制进 `Up/`。若安装包比源码旧，会在结束时打印 `[warn]` 提醒先执行 `npm run build:ppt`；加 `--build` 可让脚本自动重建安装包后再同步，保证 `Up/` 里的 exe 含最新改动。`Up/` 为生成物，已加入 `.gitignore` 与 ESLint 忽略列表。

`Up/` 可直接作为绿色包启动：打包脚本会自动生成 `Up/run.cmd`（Windows）与 `Up/run.sh`（macOS / Linux），按 `Up/node_modules` → 上级项目 `node_modules` → 全局 `electron` 的顺序查找 Electron 并启动 `Up/`，无需在 `Up/` 内执行 `npm install` 或 build。

## 已知限制

- 云端 AI 生图要求网关提供 OpenAI `images/generations` 接口；对话类网关无法生图，请使用本地生图。
- 本地生图仅支持内置 14 个矢量母题，新增母题需在 `src/main/visual-art.js` 扩展。
- 参考资料仅解析纯文本（不解析图片 OCR、不做版式还原），且只注入前 12000 字。
- `safeStorage` 在无系统密钥环的环境会回退为明文存储（设置面板无感）。
- 暂不支持公司 `.pptx` 模板的无损替换（仅做主题色 / 字体提取）；暂不做截图 + 视觉模型的溢出检测。
- `build:mac` / `build:linux` 已配置目标格式，但当前在 Windows 上开发，尚未在 macOS / Linux 实机验证签名与公证流程。

## 路线图

- [x] AI 大纲生成、四层结构兜底、内容质检与单页 AI 改稿
- [x] 9 种内容方向、参考资料上传解析
- [x] 16:9 实时预览、双引擎配图、主题推荐与品牌主色
- [x] 仓库门面与交付：MIT 协议、CI、README / SPEC、冒烟脚本入库、PDF / PNG 导出
- [x] 编辑闭环：大纲增删 / 排序 / 复制、草稿自动保存与恢复、单页重绘配图与生成取消、大纲 JSON / Markdown 导入导出
- [x] 拉开差距：6 套行业模板与 `.pptx` 主题提取、折线 / 饼图 / 原生表格、内容语言选择、发布工程（单实例锁、窗口状态记忆、文件日志、自动更新、Windows NSIS + Portable exe、macOS / Linux 打包配置）
- [x] 语义版式与体验升级：时间线 / 分层架构 / 非对称 Bento / 漏斗金字塔、封面 3 变体、图文 bleed 破框、启动 Splash 画面

## 打赏

如果这个项目对你有帮助，欢迎 Star 支持一下 ⭐，也欢迎下方收款码请作者喝杯咖啡：

<img src="src/assets/receiveMark.jpg" alt="打赏收款码" width="220">

## 许可

[MIT](./LICENSE) © fogyisland
