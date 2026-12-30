/* The in-app guide.
   It is one classic script so the text can live in its own file instead of
   growing the shell page; the help panel inserts the markup it holds.
   The content is plain HTML, authored here, so it needs no escaping beyond
   the obvious one. */
window.CREATEPPT_HELP = `
<section class="help-section">
  <h3>三步做出第一份演示</h3>
  <ol class="help-steps">
    <li><strong>填主题</strong>：在左侧写清楚你要讲什么、讲给谁听。写得越具体，大纲越贴近你要的东西。</li>
    <li><strong>选方向与密度</strong>：内容方向决定叙事结构，内容密度决定每页放多少字。</li>
    <li><strong>生成</strong>：点「生成内容」拿到大纲 → 在右侧逐页调 → 再点「生成 PPT」出文件。</li>
  </ol>
  <p class="help-note">没有 API Key 也能用：点「跳过 AI，直接生成基础大纲」可跳过模型，手写大纲后照样导出。</p>
</section>

<section class="help-section">
  <h3>创建页 · 主题与参考资料</h3>
  <dl class="help-list">
    <div><dt>PPT 主题</dt><dd>整份演示要讲的主题，会作为提示词交给模型。带上受众、场景与目的（例如「面向中学教师的 AI 教学落地，三十分钟分享」），比一句话主题出稿好得多。</dd></div>
    <div><dt>上传文件</dt><dd>参考资料，可选。支持 Word / PDF / PPT / Markdown。解析出的正文会作为参考素材注入提示词，模型只引用其中出现过的数据。点文件名右侧的「移除」可清掉。</dd></div>
    <div><dt>场景模板</dt><dd>一次套用配色 + 内容方向 + 建议页数。选了模板后，下面的方向与页数会被覆盖。</dd></div>
    <div><dt>导入 .pptx 主题</dt><dd>从一份现成的 .pptx 里提取主题色与字体，生成品牌定制主题。适合要和公司现有模板保持一致的场合。</dd></div>
    <div><dt>内容方向</dt><dd>9 种受众与叙事结构：自动判断（按主题匹配场景）、经营决策汇报、工作复盘 / 述职、教学培训、商业路演、产品发布、学术答辩 / 课题汇报、项目立项 / 方案汇报、品牌宣讲 / 招商推介。它决定语气、证据偏好和页序。</dd></div>
    <div><dt>内容语言</dt><dd>跟随主题自动判断（中 / 英），或锁定中文 / English。决定正文、目录、图表标签与结尾页文案的语言。</dd></div>
    <div><dt>内容密度</dt><dd><strong>精简</strong>（每页 2–3 条）、<strong>标准</strong>（3–5 条）、<strong>详实</strong>（4–6 条，含机制与落地步骤）。同时决定质检时的正文长度上限。精简适合路演与电梯汇报，详实适合评审与方案宣讲。</dd></div>
    <div><dt>页面切换</dt><dd>写进 PPTX 的放映切换效果，15 种可选（无切换 / 淡入淡出 / 推进 / 擦除 / 溶解 / 拆分 / 缩放 / 圆形 / 菱形 / 十字 / 楔形 / 切入 / 快速闪烁 / Morph）。Morph 需要 Office 365 / PowerPoint 2019+，旧版与 WPS 自动降级为淡入淡出。</dd></div>
  </dl>
</section>

<section class="help-section">
  <h3>创建页 · 配色与风格</h3>
  <dl class="help-list">
    <div><dt>配色主题</dt><dd>19 套内置主题，点色块直接切换，右侧会显示当前主题名。切换后本地配图会按新配色重绘。</dd></div>
    <div><dt>AI 推荐</dt><dd>由模型根据主题与已生成的大纲推荐一套配色。</dd></div>
    <div><dt>品牌主色</dt><dd>选一个色值点「应用品牌色」，得到以它为主色的自定义主题。</dd></div>
    <div><dt>浅色系 / 深色系</dt><dd>整套主题的明暗基调。深色适合发布会与屏幕演示，浅色适合打印与文档。</dd></div>
    <div><dt>图示风格（规整 / 手绘）</dt><dd>切换 Mermaid 图示与流程图的观感：规整矢量适合商务，手绘适合教学与分享。</dd></div>
    <div><dt>3D 配图风格</dt><dd>点「选择 / 组合」打开弹窗，可选「智能混搭」或 18 种预设风格（科技与未来 5 种、商务与咨询 4 种、创意与发布 5 种、柔和与人文 4 种），也可以自由多选 2 种以上形成专属组合。全部自动关联当前主题色。</dd></div>
    <div><dt>页数</dt><dd>滑杆 3–20 页，建议 8–20 页。页数 ≥ 5 时会要求至少一个章节页，用来分节。</dd></div>
  </dl>
</section>

<section class="help-section">
  <h3>创建页 · 生成与结果</h3>
  <dl class="help-list">
    <div><dt>生成内容</dt><dd>调用模型生成结构化大纲（结论式标题 + 内容主旨 + 可执行要点）。生成中按钮会显示进度。</dd></div>
    <div><dt>跳过 AI，直接生成基础大纲</dt><dd>不调用模型，按主题与页数铺一套基础页式骨架（封面 / 目录 / 内容页 / 结尾页），随后自己在编辑器里写内容。</dd></div>
    <div><dt>生成完成 · 打开文件夹</dt><dd>生成结束后左侧出现结果卡片，列出文件保存位置，点「打开文件夹」直接在资源管理器里定位。</dd></div>
    <div><dt>错误提示</dt><dd>生成失败时左下角出现红色条，写明具体原因（Key 无效、模型未返回正文、超出页数范围等）。</dd></div>
  </dl>
</section>

<section class="help-section">
  <h3>编辑器 · 工具栏</h3>
  <dl class="help-list">
    <div><dt>AI 质检修复</dt><dd>逐页检查占位文本、标题过长、要点过多、正文超出密度上限、标题重复、版式重复，<strong>只把有问题的页</strong>发回模型重写，正常的页不动。</dd></div>
    <div><dt>叙事体检</dt><dd>整份演示的论证体检：先让模型写出这份演示要证明什么，再逐页检查论点是否回收、叙事主线是否完整、每页是否支撑上一页、结论有没有落到行动。它会点名具体页，可接着用「AI 质检修复」改。</dd></div>
    <div><dt>视觉体检</dt><dd>把渲染出来的幻灯片交给<strong>支持视觉</strong>的模型看，检查文字溢出、留白失衡、层级比例、相邻页重复、图表标签可读性。模型不支持视觉时会明确报错，不会静默跳过。</dd></div>
    <div><dt>配图风格</dt><dd>按钮上会显示当前风格组合，点开是同一个 3D 配图风格弹窗。</dd></div>
    <div><dt>生成配图</dt><dd>为所有可配图的页生成插画。封面与普通文案页会配图；数据页与章节页刻意不配图，避免遮住数据。</dd></div>
    <div><dt>补齐缺图</dt><dd>只补还没有配图的页，已有的保持不动。</dd></div>
    <div><dt>生成 PPT</dt><dd>按当前大纲与配图导出 .pptx，会先弹保存对话框。</dd></div>
  </dl>
</section>

<section class="help-section">
  <h3>编辑器 · 预览与子栏</h3>
  <dl class="help-list">
    <div><dt>预览区</dt><dd>16:9 实时预览。改动标题、要点或主题后，预览会跟着重画；预览与导出用的是同一套渲染代码，所见即所得。</dd></div>
    <div><dt>导出 PDF</dt><dd>按当前 16:9 预览导出 PDF 文档。</dd></div>
    <div><dt>导出 PNG</dt><dd>按当前 16:9 预览逐页导出 PNG 图片，保存到你选的文件名所在的文件夹。</dd></div>
    <div><dt>导入大纲</dt><dd>从 JSON / Markdown 文件导入大纲并替换当前大纲。Markdown 支持 front matter、<code>---</code> 分页、表格（表格会变成图表或原生表格）。</dd></div>
    <div><dt>导出 JSON / 导出 MD</dt><dd>把当前大纲导出成文件，便于版本管理或交给同事再改。JSON 与 Markdown 可互相导入。</dd></div>
    <div><dt>＋ 添加页</dt><dd>在末尾加一个内容页。封面与目录页被锁定，不能移动或删除。</dd></div>
    <div><dt>取消配图</dt><dd>批量生成配图过程中出现，点它中止剩余的生成。</dd></div>
    <div><dt>草稿提示条</dt><dd>发现未完成的草稿时出现：点「恢复草稿」接着上次继续，或点「忽略」丢弃。草稿会自动保存，窗口右上角能看到保存时间。</dd></div>
    <div><dt>图示提示条</dt><dd>某页的图示画不出来时，工具栏下方会出现红色条并写明原因（Mermaid 缺图声明、Vega-Lite spec 不合法等）。</dd></div>
  </dl>
</section>

<section class="help-section">
  <h3>编辑器 · 每一页能改什么</h3>
  <dl class="help-list">
    <div><dt>标题</dt><dd>必须是结论句（≤ 30 字），不要写成名词短语。写成「转化率提升到 8%」比「转化率」有用得多。</dd></div>
    <div><dt>内容主旨</dt><dd>标题下方主旨框里的一句话核心判断（18–42 字），不复述标题。</dd></div>
    <div><dt>内容（每行一个要点）</dt><dd>3–5 条完整短句（14–36 字）。特殊写法会被识别成不同版式：<code>数值|说明</code> 变数据卡、<code>类别|数值</code> 变图表、<code>列1|列2|列3</code> 变表格、<code>第一步 名称：说明</code> 变步骤、<code>2024年：说明</code> 变时间线、<code>XX层：说明</code> 变分层、<code>对象：说明</code> 变对比、<code>标题含漏斗/转化</code> 变漏斗。表格列宽会按各列实际文字长度自动分配。</dd></div>
    <div><dt>演讲备注</dt><dd>写进 PowerPoint 备注页。留空则按标题与要点自动生成。</dd></div>
    <div><dt>语义图示</dt><dd>可选，覆盖自动版式。<br />
      <strong>Mermaid</strong>：代码必须以 <code>flowchart LR</code> / <code>graph TD</code> / <code>sequenceDiagram</code> 等图声明开头，箭头只用 <code>--&gt;</code>、<code>-.-&gt;</code>、<code>==&gt;</code>（粗箭头 <code>--&gt;&gt;</code> 不支持，会被自动改写）。<br />
      <strong>AntV 信息图</strong>：一段 DSL（<code>infographic &lt;模板 id&gt;</code> + <code>data</code> 块），覆盖 21 个模板家族。<br />
      <strong>Vega-Lite</strong>：树图、热力图、瀑布图、箱线图等长尾图表，写 JSON spec。</dd></div>
    <div><dt>AI 改写</dt><dd>在输入框写修改要求后回车，只改写这一页，并清空该页配图。</dd></div>
    <div><dt>重绘配图</dt><dd>只给这一页换一张图（构图会变）。内容或配色改了会出现「已过期」标记。</dd></div>
    <div><dt>上移 / 下移 / 复制 / 删除</dt><dd>页面顺序操作。封面与目录页锁定。</dd></div>
  </dl>
</section>

<section class="help-section">
  <h3>配图</h3>
  <dl class="help-list">
    <div><dt>本地生图（默认）</dt><dd>不调用任何生图 API，完全离线。内置 14 个矢量母题（连接网络、增长阶梯、战略轨道、分层架构、趋势浪潮、数据矩阵、方向罗盘、流程模块、灵感火花、地平线、防护盾牌、拼图、沙漏、大脑），按页面语义选；数据页不配图。生成的插画在 PPTX 里是<strong>矢量</strong>，放大不糊。</dd></div>
    <div><dt>基于云端 AI 生图</dt><dd>走 OpenAI <code>images/generations</code> 兼容端点，需要在设置里单独填图像模型。产出是位图。</dd></div>
    <div><dt>换主题会重绘</dt><dd>切到深色主题或换配色后，本地配图按新配色重绘；云端配图只标记过期，需要手动重绘。</dd></div>
    <div><dt>风格弹窗</dt><dd>「智能混搭」按主题自动组合 primary + accent 两种风格，保证一套 PPT 一个视觉语言；「恢复智能混搭」随时退回自动。</dd></div>
  </dl>
</section>

<section class="help-section">
  <h3>设置页</h3>
  <dl class="help-list">
    <div><dt>API Endpoint</dt><dd>AI 服务的地址，可填基础地址（如 <code>https://api.minimax.chat/v1</code>）或完整的 chat/completions 地址。</dd></div>
    <div><dt>API Key</dt><dd>认证密钥。用系统密钥库加密后存在本机，不会明文落盘。</dd></div>
    <div><dt>获取可用模型</dt><dd>用 Endpoint + API Key 拉一遍模型列表，下拉里点一个即可填入模型名称。这是验证 Key 是否正确最快的方式。</dd></div>
    <div><dt>Temperature</dt><dd>0–1，越低越稳。0.7 是默认值。</dd></div>
    <div><dt>Max Tokens</dt><dd>1000–32000，默认 4000，足够 16 页大纲。模型不支持「关闭思考」时调到 12000 以上，否则 token 会被思考吃掉。</dd></div>
    <div><dt>思考强度</dt><dd>「关闭思考（最快，推荐）」到「高」，另有「不指定」交给模型。推理型模型（DeepSeek 系列）默认关闭思考，不支持该参数的网关会自动忽略。</dd></div>
    <div><dt>默认输出路径</dt><dd>PPTX 的默认保存目录，点「选择」挑一个文件夹。</dd></div>
    <div><dt>生图引擎</dt><dd>本地生图（免 API、离线）或基于云端 AI 生图。</dd></div>
    <div><dt>生图配置共用 / 独立配置</dt><dd>共用时云端生图复用上面同一个 Endpoint 与 Key；独立配置时另填一套图像端点与密钥。</dd></div>
    <div><dt>保存设置</dt><dd>设置即时生效并写入本机。窗口位置、草稿与日志也在同一目录。</dd></div>
  </dl>
</section>

<section class="help-section">
  <h3>导出与放映</h3>
  <dl class="help-list">
    <div><dt>PPTX</dt><dd>16:9（10 × 5.625 英寸），含封面、目录、正文、结尾页与演讲备注，全部为可编辑的形状与文本。</dd></div>
    <div><dt>PDF / PNG</dt><dd>与屏幕预览同一套渲染代码，所见即所得。</dd></div>
    <div><dt>页面切换</dt><dd>写在每页的 OOXML 里。Morph 需 Office 365 / PowerPoint 2019+，旧版与 WPS 自动降级为淡入淡出；其余切换各版本都支持。</dd></div>
    <div><dt>矢量插画</dt><dd>本地生成的插画以矢量嵌入 PPTX，在 PowerPoint 里放大到 400% 依然清晰。</dd></div>
  </dl>
</section>

<section class="help-section">
  <h3>常见问题</h3>
  <dl class="help-list">
    <div><dt>图示选了下拉但没画出来</dt><dd>看编辑器工具栏下方的红色提示条，它会写明原因。Mermaid 代码必须带 <code>flowchart LR</code> 之类的图声明。</dd></div>
    <div><dt>模型报 401 / 403</dt><dd>API Key 或 Endpoint 不对。在设置页点一次「获取可用模型」就知道。</dd></div>
    <div><dt>模型只回了思考没有正文</dt><dd>推理模型把输出额度吃完了。把思考强度调低、Max Tokens 调到 12000 以上。</dd></div>
    <div><dt>提示「页数太少」</dt><dd>叙事体检至少要 3 页。</dd></div>
    <div><dt>视觉体检报错说模型不支持视觉</dt><dd>视觉体检需要多模态模型。换个支持的模型，或只用叙事体检。</dd></div>
    <div><dt>草稿不见了</dt><dd>草稿写在系统用户数据目录（<code>userData</code>）下，与日志同级。窗口位置与设置也在那里。</dd></div>
    <div><dt>页面很卡</dt><dd>预览是每次编辑后重算的，页数越多越慢。可以先关掉预览再导出。</dd></div>
    <div><dt>配图全都不见了</dt><dd>数据页与章节页本来就不配图，这是刻意的：插画会遮住数据。</dd></div>
  </dl>
  <p class="help-note">离线可用：本地生图、模板、主题、版式与导出全部在本机完成，只有大纲生成与云端生图需要联网。</p>
</section>
`;
