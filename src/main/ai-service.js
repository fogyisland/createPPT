const MODELS_TIMEOUT_MS = 15000;
const { THEMES } = require('./themes');
const { describeThemeGuides } = require('./theme-guide');
const { describeMotifGuides, MOTIF_IDS } = require('./visual-art');
const { normalizeOutlinePlan, normalizePage } = require('./outline-schema');
const { auditOutline } = require('./slide-qa');
const { extractOutlinePlan, repairJsonText } = require('./json-repair');
const { describeDirection, directionLine, getDirection, DEFAULT_DIRECTION_ID } = require('./content-directions');
const { describeLanguage } = require('./deck-labels');

const MAX_REFERENCE_CHARS = 12000;
const FIRST_TIMEOUT_MS = 90000;
const RETRY_TIMEOUT_MS = 180000;
const REASONING_RETRY_MIN = 12000;
const REASONING_RETRY_MAX = 16000;
const REASONING_EFFORT_VALUES = new Set(['none', 'minimal', 'low', 'medium', 'high']);
const DEFAULT_REASONING_EFFORT = 'none';

function buildReferenceSection(reference) {
  if (!reference || typeof reference !== 'object') return '';
  const text = String(reference.text || '').trim();
  if (!text) return '';
  const name = String(reference.fileName || '参考资料').trim().slice(0, 80);
  const excerpt = text.length > MAX_REFERENCE_CHARS ? text.slice(0, MAX_REFERENCE_CHARS) : text;
  const count = text.length > MAX_REFERENCE_CHARS
    ? `资料共 ${text.length} 字，以下为前 ${MAX_REFERENCE_CHARS} 字节选`
    : `资料共 ${text.length} 字`;
  return `\n\n【参考资料】
文件名：${name}（${count}）
使用要求：
· 只引用资料中明确出现的事实、数据、案例与观点，不得编造或改动数字；资料未覆盖的部分可基于主题常识补充，但不要虚构具体数据。
· 把资料提炼成观点句与要点，不要逐字照抄原文或整页粘贴段落。
· 资料与主题冲突或无关时，以主题为准。
资料正文：
"""
${excerpt}
"""`;
}

async function fetchWithTimeout(url, options, timeoutMs, externalSignal) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
  }
}

function chapterBudget(pages) {
  const totalPages = Number(pages);
  if (!Number.isFinite(totalPages) || totalPages < 5) {
    return '当前页数少于 5 页时不强制单独章节页，但仍需按逻辑层次组织内容。';
  }
  const bodyPages = totalPages - 3;
  const minChapters = Math.max(1, Math.round(bodyPages / 4));
  return `本稿共 ${totalPages} 页：扣除封面、目录、「总结与行动」后正文 ${bodyPages} 页，正文至少包含 ${minChapters} 个章节页，每章 = 1 个章节页 + 1–4 个内容页（页数紧张时 1 个内容页即可，页数充足时 2–4 个内容页）。`;
}

function buildOutlinePrompt(topic, pages, directionId = DEFAULT_DIRECTION_ID, reference = null, language = 'auto') {
  const direction = getDirection(directionId);
  const referenceSection = buildReferenceSection(reference);
  return `你是一位顶级咨询公司的 PPT 内容策划总监，请遵循演示文稿的经典理论框架（开头—主体—结尾，结论先行、以上统下、逻辑递进、首尾呼应），围绕下面的主题，为「${direction.label}」这一内容方向的听众策划一份刚好 ${pages} 页的演示文稿。

主题：${topic}

${describeDirection(direction.id)}

【演示文稿理论框架】
· 开头（建立共识）：第 1 页封面给出观点式主标题与一句话副标题；第 2 页目录勾勒全篇逻辑主线（目录由章节页自动生成，本页留空）。
· 主体（论证展开）：正文必须分节，有节才有重点；按「为什么 → 是什么 → 怎么做 → 会怎样」的论证链推进，每章以章节页开场，章内按「结论 → 依据 → 行动」组织内容页；每页只讲一个论点，标题就是这一页的结论。
· 结尾（总结升华）：大纲最后一页固定为「总结与行动」页，回顾 2–4 条核心结论并给出下一步行动或展望；程序会在它之后自动追加一页「Thanks」作为全篇终点，Thanks 不写入 outline。

只输出一个合法 JSON 对象（不要 Markdown 代码块、不要任何额外说明），结构如下：
{
  "title": "演示文稿主标题（有观点、有张力，12–24 字）",
  "outline": [
    {"page": 1, "title": "封面", "summary": "一句话副标题", "content": [], "notes": "开场白", "visual": "horizon"},
    {"page": 2, "title": "目录", "summary": "", "content": [], "notes": "介绍本次分享的脉络", "visual": "compass"},
    {"page": 3, "title": "第一部分 章节名", "summary": "本章要回答的核心问题（一句话）", "content": ["子议题 1", "子议题 2"], "notes": "章节转场语", "visual": "layers"},
    {"page": 4, "title": "结论式页标题", "summary": "内容主旨：一句话说清这一页的核心判断（18–42 字）", "content": ["要点 1：具体事实、依据或做法（14–36 字）", "要点 2：……", "要点 3：……"], "notes": "这一页的讲解要点", "visual": "growth"}
  ]
}

【硬性要求】
1. outline 必须恰好 ${pages} 页（不含自动追加的 Thanks 页），page 从 1 连续编号；第 1 页固定为封面（summary 写副标题），第 2 页固定为目录（summary 与 content 留空，目录由各章节页自动生成），第 ${pages} 页固定为「总结与行动」页（标题写结论，summary 与 3–5 条要点齐全），禁止写成章节页或结尾页。
2. 正文必须用「节」组织（有节才有重点）：${chapterBudget(pages)}
   · 每章以章节页开场，章节页标题严格写成「第一部分 章节名」「第二部分 章节名」……，summary 写本章核心议题，content 写 1–3 条子议题；章节页后安排 1–4 个内容页。章节按「背景与问题 → 洞察与方案 → 路径与证据 → 行动与展望」推进，不平行罗列；除总结页外，每个内容页都必须归属于某一章，禁止跳过分节直接堆砌内容页。
   · 5 页示例：第 1 页封面、第 2 页目录、第 3 页「第一部分 章节名」（章节页）、第 4 页内容页（结论式标题 + summary + 3–5 条要点）、第 5 页「总结与行动」。
3. 每个内容页必须同时具备三部分：结论式标题 + summary 内容主旨 + content 要点，缺一不可，禁止只写标题。
   · 标题：结论式观点句，不超过 30 字，不要用「背景分析」「方案介绍」「总结」这类空泛标题。
   · summary：一句话核心判断（18–42 字），回答「所以呢」，不得与标题重复，不得写成短语标签；它会显示在标题下方的主旨框里。
   · content：3–5 条要点，每条 14–36 字，必须是含事实、依据、机制、做法或案例的完整短句；禁止名词短语堆砌、空泛口号或与 summary 重复；它会显示在主旨框下方的要点区。
4. 根据内容形态选用下列页面，并严格套用书写约定，程序会自动匹配对应版式：
   · 数据指标页（2–4 项）：每条写成「数值|说明」，如 "85%|教师备课效率提升"、"3.2倍|批改速度提升"。
   · 图表页（3–6 项，同一单位）：每条写成「类别|数值」，如 "课前备课|85%"、"课后批改|70%"、"学情分析|60%"；标题含「趋势/增长/走势/变化」时程序自动画折线图，含「占比/构成/分布/份额」时自动画饼图，其余画条形图；没有可靠数据时不要编造精确数字，改用要点页或观点页。
   · 表格页（表头 + 1–6 行，2–5 列）：每条一行，用「|」分隔且列数一致，第一行为表头，如 "维度|现状|目标"、"成本|高|可控"；适合多维对比，列数不要超过 5 列。
   · 流程/路径页（3–5 项）：每条以「第一阶段」「第二步」「Step 1」等开头并接说明，如 "第一阶段 试点验证：选取 2–3 个学科跑通流程"。
   · 时间线页（2–5 项）：每条以年份或阶段开头并用冒号接说明，如 "2024年：完成单校试点"、"短期：先稳住基本盘"。
   · 分层架构页（2–5 项）：标题写「架构 / 分层 / 体系」等，每条写成「XX层：说明」，如 "应用层：面向教师的课堂工具"。
   · 漏斗/金字塔页（3–6 项，同一单位且数值单调）：标题含「漏斗 / 转化 / 金字塔」，按「类别|数值」书写，如 "报名|1000"、"面试|420"。
   · 对比页（恰好 2 条）：标题包含「对比」或「VS」，每条写成「对象：说明」，如 "传统备课：依赖个人经验，重复劳动多"。
   · 多维度要点页（4–5 条）：每条写成「短标签：说明」（标签不超过 10 字），如 "课堂：实时互动与即时反馈"，自动匹配非对称网格。
   · 金句/观点页：content 只写 1 条完整判断句（25–60 字），此时 summary 写支撑它的事实或背景。
5. 叙事要有推进感：现状与问题 → 关键洞察 → 方案与路径 → 证据（数据/图表/对比）→ 行动与展望；相邻页面的形态必须错开，不要连续两页使用同一种写法或同一种版式；开篇提出的问题必须在结尾得到回应。
6. 每页都必须填写 "notes"：1–3 句口语化的演讲备注（40–90 字），提示讲者这一页要讲的重点和过渡；封面、目录、章节页、总结页也要写。
7. 每页填写 "visual"：从下面的视觉母题中选一个最贴合该页含义的 id（本地配图引擎会据此绘制与主题色一致的插画，不需要图片 API）：
${describeMotifGuides()}
8. 语言要求：${describeLanguage(language, topic).promptLine}${referenceSection}`;
}

function buildThemePrompt(topic, content) {
  const pages = Array.isArray(content && content.outline) ? content.outline : [];
  const digest = pages.slice(0, 16).map((page) => {
    const items = (Array.isArray(page.content) ? page.content : []).slice(0, 3).join('；');
    const gist = String(page.summary || '').trim() || items;
    return `- ${page.title || ''}${gist ? `：${gist}` : ''}`;
  }).join('\n');
  return `你是一位专业的演示设计总监，请根据下面的演示主题与大纲，从给定的配色主题列表中选出最贴合的一份。

主题：${topic || (content && content.title) || '未命名演示'}
大纲摘要：
${digest || '- （仅主题，无大纲）'}

可选主题（只能从以下 id 中选择一个）：
${describeThemeGuides()}

只输出一个合法 JSON 对象（不要 Markdown 代码块、不要额外说明）：
{"themeId": "主题 id", "reason": "不超过 30 字的推荐理由，说明气质与适用场景"}`;
}

function parseThemePick(text) {
  const match = String(text || '').match(/\{[\s\S]*\}/);
  if (!match) throw new Error('AI 未返回有效的主题推荐');
  let parsed;
  try {
    parsed = JSON.parse(match[0]);
  } catch (err) {
    throw new Error('AI 返回的主题推荐无法解析', { cause: err });
  }
  const themeId = String(parsed.themeId || '').trim();
  if (!THEMES[themeId]) throw new Error(`AI 推荐的配色主题不存在：${themeId || '空'}`);
  return { themeId, reason: String(parsed.reason || '').trim().slice(0, 60) };
}

function buildChatRequestBody({ modelName, prompt, maxTokens, temperature, reasoningEffort }) {
  const body = {
    model: modelName,
    messages: [{ role: 'user', content: prompt }],
    max_tokens: maxTokens,
    temperature
  };
  if (REASONING_EFFORT_VALUES.has(reasoningEffort)) body.reasoning_effort = reasoningEffort;
  return body;
}

// Some OpenAI-compatible gateways (DeepSeek-style reasoning models) spend the
// whole max_tokens budget on hidden thinking before writing anything. Sending
// `reasoning_effort: "none"` turns that off where supported. Gateways that do
// not know the field answer 400/422, so retry once without it and let the
// budget-based reasoning fallback in generateContent handle those providers.
async function requestChatReply({ prompt, apiKey, apiEndpoint, modelName, temperature, maxTokens, timeoutMs, reasoningEffort }) {
  const endpoint = resolveChatEndpoint(apiEndpoint);
  const headers = {
    'Authorization': `Bearer ${apiKey}`,
    'Content-Type': 'application/json'
  };
  const send = (effort) => fetchWithTimeout(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(buildChatRequestBody({ modelName, prompt, maxTokens, temperature, reasoningEffort: effort }))
  }, timeoutMs);
  let response = await send(reasoningEffort);
  if (!response.ok && REASONING_EFFORT_VALUES.has(reasoningEffort)
    && (response.status === 400 || response.status === 422)) {
    console.warn(`Chat endpoint rejected reasoning_effort=${reasoningEffort} (HTTP ${response.status}), retrying without it`);
    try { await response.text(); } catch (err) { console.warn('Discarding rejected chat response failed:', err.message || err); }
    response = await send('default');
  }
  if (!response.ok) {
    throw new Error(`API ${response.status}: ${await response.text()}`);
  }
  const result = await response.json();
  const choice = result.choices?.[0] || {};
  const message = choice.message || {};
  const rawContent = message.content ?? '';
  const content = Array.isArray(rawContent)
    ? rawContent.map((part) => (typeof part === 'string' ? part : (part && part.text) || '')).join('')
    : String(rawContent);
  const usage = result.usage || {};
  const reasoningDetails = usage.completion_tokens_details || {};
  const reasoningTokens = Number(reasoningDetails.reasoning_tokens || 0);
  const reasoning = typeof message.reasoning_content === 'string' ? message.reasoning_content : '';
  return {
    content,
    finishReason: choice.finish_reason || '',
    reasoning,
    reasoningTokens: Number.isFinite(reasoningTokens) ? reasoningTokens : 0
  };
}

async function requestChatContent(options) {
  const reply = await requestChatReply(options);
  return reply.content;
}

function hasReasoningSignal(reply) {
  if (!reply) return false;
  if (Number(reply.reasoningTokens) > 0) return true;
  return Boolean(reply.reasoning && String(reply.reasoning).trim());
}

// Reasoning models (DeepSeek-style) spend completion tokens on hidden thinking
// before emitting content; a small default max_tokens can be consumed entirely
// by reasoning and return empty content. Retry with a much larger budget and a
// longer timeout in that case, and keep the legacy budget bump otherwise.
function chooseRetryBudget(baseBudget, reply) {
  const isEmpty = !String((reply && reply.content) || '').trim();
  const reasoningHeavy = hasReasoningSignal(reply) || (isEmpty && reply && reply.finishReason === 'length');
  if (reasoningHeavy) {
    const boosted = Math.min(Math.max(baseBudget * 3, REASONING_RETRY_MIN), REASONING_RETRY_MAX);
    return Math.max(baseBudget, boosted);
  }
  return Math.max(baseBudget, Math.min(Math.max(baseBudget * 2, baseBudget + 2000), 12000));
}

function outlineFailureMessage(reply) {
  const text = String((reply && reply.content) || '').trim();
  if (!text) {
    if (hasReasoningSignal(reply)) {
      return '模型只返回了思考过程，没有输出大纲（输出额度被推理占满）。请在「设置」里把 Max Tokens 调大到 12000 以上，或换用非推理型模型后重试';
    }
    return '模型返回内容为空，请重试，或在「设置」中更换模型';
  }
  if (reply && reply.finishReason === 'length') {
    return '模型输出被截断，未得到完整大纲。请在「设置」里调大 Max Tokens，或减少页数后重试';
  }
  const preview = text.replace(/\s+/g, ' ').slice(0, 60);
  return `模型没有按格式返回大纲 JSON（回复开头：${preview}）。请重试，或换用更擅长结构化输出的模型`;
}

function parseOutlineCandidate(reply, topic, pages) {
  const extracted = extractOutlinePlan(reply);
  if (!extracted.plan) return { ok: false, partial: false };
  const { content, repairs } = normalizeOutlinePlan(extracted.plan, { pages, topic });
  if (!content || content.outline.length === 0) return { ok: false, partial: Boolean(extracted.partial) };
  if (repairs.length > 0) console.warn('Outline normalisation repairs:', repairs);
  return { ok: true, content, partial: Boolean(extracted.partial) };
}

function isUsablePlan(parsed, pages) {
  if (!parsed || !parsed.ok || parsed.partial) return false;
  const list = parsed.content && parsed.content.outline;
  if (!Array.isArray(list) || list.length === 0) return false;
  return !(Number.isFinite(pages) && pages > 0 && list.length < pages);
}

async function generateContent(topic, pages, apiKey, apiEndpoint, modelName, temperature, maxTokens, direction, reference, language = 'auto', reasoningEffort = DEFAULT_REASONING_EFFORT) {
  const baseBudget = maxTokens || 4000;
  const request = {
    prompt: buildOutlinePrompt(topic, pages, direction, reference, language),
    apiKey,
    apiEndpoint,
    modelName,
    temperature: typeof temperature === 'number' && Number.isFinite(temperature) ? temperature : 0.7,
    maxTokens: baseBudget,
    timeoutMs: FIRST_TIMEOUT_MS,
    reasoningEffort
  };
  let first;
  try {
    first = await requestChatReply(request);
  } catch (err) {
    if (err && (err.name === 'AbortError' || /abort/i.test(String(err.message || '')))) {
      throw new Error('请求超时：模型在规定时间内没有返回大纲，请检查网络或换用更快的模型后重试', { cause: err });
    }
    throw err;
  }
  const firstParsed = parseOutlineCandidate(first.content, topic, pages);
  if (isUsablePlan(firstParsed, pages)) return firstParsed.content;

  const retryBudget = chooseRetryBudget(baseBudget, first);
  let second = null;
  let retryError = null;
  try {
    second = await requestChatReply({
      ...request,
      temperature: Math.min(request.temperature, 0.5),
      maxTokens: retryBudget,
      timeoutMs: RETRY_TIMEOUT_MS
    });
  } catch (err) {
    retryError = err;
    console.warn('Outline retry failed, using first reply:', err.message || err);
  }
  if (second) {
    const retryParsed = parseOutlineCandidate(second.content, topic, pages);
    if (isUsablePlan(retryParsed, pages)) return retryParsed.content;
    if (retryParsed.ok && !retryParsed.partial) {
      if (!firstParsed.ok) return retryParsed.content;
      return retryParsed.content.outline.length >= firstParsed.content.outline.length
        ? retryParsed.content : firstParsed.content;
    }
    if (retryParsed.ok && (!firstParsed.ok || (firstParsed.partial
      && retryParsed.content.outline.length > firstParsed.content.outline.length))) {
      return retryParsed.content;
    }
  }
  if (firstParsed.ok) return firstParsed.content;
  if (second) throw new Error(outlineFailureMessage(second));
  const cause = retryError ? `（重试失败：${retryError.message || retryError}）` : '';
  throw new Error(`${outlineFailureMessage(first)}${cause}`);
}

// Parses the raw chat reply into a normalised plan. Syntactically broken JSON
// is repaired first and truncated replies keep every complete page object;
// replies with no recoverable JSON throw instead of fabricating placeholder
// pages (the UI offers an explicit "skip AI" action for a manual skeleton).
function parseOutlineReply(reply, topic, pages) {
  const parsed = parseOutlineCandidate(reply, topic, pages);
  if (!parsed.ok) {
    console.warn('AI outline reply has no recoverable JSON');
    throw new Error(outlineFailureMessage({ content: reply }));
  }
  if (parsed.partial) console.warn('AI outline reply was truncated or malformed, kept salvaged pages');
  return parsed.content;
}

function buildRepairPrompt(topic, pages, warnings, direction, language = 'auto') {
  return `你是一位严谨的演示文稿内容编辑。下面的页面在自动质检中被指出问题，请只修复这些页面，保持原有观点与事实不变，不要编造数据。

演示主题：${topic || '未命名演示'}
${directionLine(direction)}
需要修复的页面（JSON）：
${JSON.stringify(pages, null, 2)}

质检问题：
${warnings.map((warning) => `- ${warning}`).join('\n')}

修复要求：
1. 只输出一个 JSON 数组（不要 Markdown 代码块、不要任何额外说明），每个元素完整描述一页：{"page": 页码, "title": "标题", "summary": "内容主旨", "content": ["要点"], "notes": "演讲备注", "visual": "母题 id"}。
2. 标题写成结论式观点句且不超过 34 字；summary 写一句话核心判断（18–42 字，不与标题重复）；content 为 3–5 条、每条 14–36 字（最多 48 字）且含事实、依据或做法，仅 1 条完整判断句时不超过 85 字；禁止只写标题或名词短语。
3. 保留原有写法约定：「数值|说明」「类别|数值」「行内用 | 分隔的表格行（首行表头）」「第一阶段 …」「对象：说明」。
4. notes 写 1–3 句口语化讲解（40–90 字）；visual 从 ${MOTIF_IDS.join(' / ')} 中选择。
5. 逐一消除上面列出的质检问题，页码必须与输入页面的 page 一致。
6. 语言要求：${describeLanguage(language, topic).promptLine}`;
}

function parseLooseJson(candidate) {
  try {
    return JSON.parse(repairJsonText(candidate));
  } catch {
    return null;
  }
}

function parseRepairPages(text) {
  const match = String(text || '').match(/\[[\s\S]*\]/);
  if (!match) throw new Error('AI 未返回有效的修复结果');
  let parsed;
  try {
    parsed = JSON.parse(match[0]);
  } catch (err) {
    parsed = parseLooseJson(match[0]);
    if (!parsed) throw new Error('AI 返回的修复结果无法解析', { cause: err });
  }
  if (!Array.isArray(parsed) || parsed.length === 0) throw new Error('AI 未返回需要修复的页面');
  return parsed;
}

function collectFlaggedPages(warnings, total) {
  const flagged = new Set();
  warnings.forEach((warning) => {
    const match = String(warning).match(/第\s*(\d+)\s*页/);
    if (!match) return;
    const index = Number(match[1]) - 1;
    if (index >= 0 && index < total) flagged.add(index);
  });
  if (flagged.size === 0 && total > 0) {
    for (let i = 0; i < total; i += 1) flagged.add(i);
  }
  return Array.from(flagged).sort((a, b) => a - b);
}

function mergeRepairPatches(outline, patches, flagged) {
  const merged = outline.map((page) => ({ ...page }));
  patches.forEach((patch, patchIndex) => {
    if (!patch || typeof patch !== 'object') return;
    const pageNum = Number(patch.page);
    const byNumber = Number.isInteger(pageNum) && pageNum >= 1 && pageNum <= merged.length;
    const index = byNumber ? pageNum - 1 : flagged[patchIndex];
    if (index == null || index < 0 || index >= merged.length) return;
    const base = merged[index];
    merged[index] = {
      ...base,
      title: patch.title ?? base.title,
      summary: patch.summary ?? patch.keyMessage ?? base.summary,
      content: patch.content ?? base.content,
      notes: patch.notes ?? base.notes,
      visual: patch.visual ?? base.visual
    };
  });
  return merged;
}

// QA-driven repair loop: only pages named in the audit warnings are sent back
// to the model, their patches are merged into the plan, then the whole outline
// is audited again to report what (if anything) still needs attention.
async function repairContent({ topic, content, apiKey, apiEndpoint, modelName, temperature, maxTokens, direction, language = 'auto', reasoningEffort = DEFAULT_REASONING_EFFORT }) {
  if (!String(apiKey || '').trim()) throw new Error('请先在「模型服务」中填写 API Key');
  const outline = Array.isArray(content && content.outline) ? content.outline : [];
  const warnings = auditOutline(outline);
  if (warnings.length === 0) {
    return { content, repaired: false, warnings: [], repairedPages: [] };
  }
  const flagged = collectFlaggedPages(warnings, outline.length);
  const pages = flagged.map((index) => ({ page: index + 1, ...outline[index], visual: outline[index].visual || '' }));
  const reply = await requestChatContent({
    prompt: buildRepairPrompt(topic, pages, warnings, direction, language),
    apiKey,
    apiEndpoint,
    modelName,
    temperature: typeof temperature === 'number' ? Math.min(temperature, 0.4) : 0.3,
    maxTokens: maxTokens || 3000,
    timeoutMs: 60000,
    reasoningEffort
  });
  const patches = parseRepairPages(reply);
  const merged = mergeRepairPatches(outline, patches, flagged);
  const { content: plan, repairs } = normalizeOutlinePlan({ title: content.title, outline: merged }, { topic });
  if (repairs.length > 0) console.warn('Repair normalisation repairs:', repairs);
  const remaining = auditOutline(plan.outline);
  return {
    content: plan,
    repaired: true,
    warnings: remaining,
    repairedPages: flagged.map((index) => index + 1)
  };
}

// Single-page revision: one page goes to the model with a free-form editing
// instruction and only that page comes back, already normalised, so the rest
// of the plan stays exactly as the user edited it.
function buildRevisePrompt(topic, page, pageNum, instruction, direction, language = 'auto') {
  const current = {
    title: page.title || '',
    summary: page.summary || '',
    content: Array.isArray(page.content) ? page.content : [],
    notes: page.notes || '',
    visual: page.visual || ''
  };
  return `你是一位演示文稿的内容编辑，只改写下面指定的这一页，其余页面不在本次任务范围内。

演示主题：${topic || '未命名演示'}
${directionLine(direction)}
这是第 ${pageNum} 页，当前内容（JSON）：
${JSON.stringify(current, null, 2)}

修改要求：${instruction}

改写要求：
1. 只输出一个 JSON 对象（不要 Markdown 代码块、不要任何额外说明）：{"title": "标题", "summary": "内容主旨", "content": ["要点"], "notes": "演讲备注", "visual": "母题 id"}。
2. 只改动与修改要求相关的部分，其余观点、事实和数据必须与当前内容一致，不得编造新数据。
3. 标题写成结论式观点句且不超过 34 字；summary 写一句话核心判断（18–42 字，不与标题重复）；content 为 3–5 条、每条 14–36 字（最多 48 字）且含事实、依据或做法，仅 1 条完整判断句时不超过 85 字；禁止只写标题或名词短语。
4. 保留写法约定：「数值|说明」「类别|数值」「行内用 | 分隔的表格行（首行表头）」「第一阶段 …」「对象：说明」。
5. notes 写 1–3 句口语化讲解（40–90 字）；visual 从 ${MOTIF_IDS.join(' / ')} 中选择。
6. 语言要求：${describeLanguage(language, topic).promptLine}`;
}

function parseRevisedPage(text, basePage, pageNum) {
  const match = String(text || '').match(/\{[\s\S]*\}/);
  if (!match) throw new Error('AI 未返回有效的改稿结果');
  let parsed;
  try {
    parsed = JSON.parse(match[0]);
  } catch (err) {
    throw new Error('AI 返回的改稿结果无法解析', { cause: err });
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('AI 未返回有效的改稿结果');
  }
  const base = basePage && typeof basePage === 'object' ? basePage : {};
  const rawMotif = parsed.visual ?? parsed.motif ?? base.visual ?? '';
  const repairs = [];
  const rawSummary = parsed.summary ?? parsed.keyMessage ?? parsed.key_message ?? base.summary ?? '';
  const page = normalizePage({
    title: parsed.title ?? base.title ?? '',
    summary: rawSummary,
    content: parsed.content ?? base.content ?? [],
    notes: parsed.notes ?? base.notes ?? '',
    visual: rawMotif
  }, Math.max(0, pageNum - 1), repairs);
  page.page = pageNum;
  if (repairs.length > 0) console.warn('Page revision normalisation repairs:', repairs);
  return page;
}

async function revisePage({ topic, page, pageNum, instruction, apiKey, apiEndpoint, modelName, temperature, maxTokens, direction, language = 'auto', reasoningEffort = DEFAULT_REASONING_EFFORT }) {
  if (!String(apiKey || '').trim()) throw new Error('请先在「模型服务」中填写 API Key');
  const request = String(instruction || '').trim();
  if (!request) throw new Error('请先填写这一页的修改要求');
  if (!page || typeof page !== 'object') throw new Error('缺少需要改写的页面内容');
  const number = Number.isInteger(pageNum) && pageNum > 0 ? pageNum : 1;
  const reply = await requestChatContent({
    prompt: buildRevisePrompt(topic, page, number, request, direction, language),
    apiKey,
    apiEndpoint,
    modelName,
    temperature: typeof temperature === 'number' ? Math.min(temperature, 0.55) : 0.4,
    maxTokens: maxTokens || 2000,
    timeoutMs: 45000,
    reasoningEffort
  });
  return { page: parseRevisedPage(reply, page, number) };
}

async function recommendTheme({ topic, content, apiKey, apiEndpoint, modelName, reasoningEffort = DEFAULT_REASONING_EFFORT }) {
  if (!String(apiKey || '').trim()) throw new Error('请先在「模型服务」中填写 API Key');
  const prompt = buildThemePrompt(topic, content);
  const reply = await requestChatContent({
    prompt,
    apiKey,
    apiEndpoint,
    modelName,
    temperature: 0.3,
    maxTokens: 300,
    timeoutMs: 30000,
    reasoningEffort
  });
  return parseThemePick(reply);
}

function resolveChatEndpoint(apiEndpoint) {
  const endpoint = String(apiEndpoint || '').trim();
  if (!endpoint) throw new Error('请先填写 API Endpoint');
  let url;
  try {
    url = new URL(endpoint);
  } catch (err) {
    throw new Error(`API Endpoint 格式不正确: ${endpoint}`, { cause: err });
  }
  const path = url.pathname.replace(/\/+$/, '');
  if (/\/(?:chat\/completions|chatcompletion_v\d+|completions)$/i.test(path)) return endpoint;
  const segments = path.split('/').filter(Boolean);
  if (segments.length === 0) return `${url.origin}/v1/chat/completions`;
  const last = segments[segments.length - 1];
  if (/^v\d+(?:\.\d+)?(?:beta\d*)?$/i.test(last)) {
    return `${url.origin}/${segments.join('/')}/chat/completions`;
  }
  return endpoint;
}

// Endpoints that speak the chat-completions protocol can never generate images.
// Posting an image body there only yields confusing "messages 字段格式错误" 400s,
// so candidate URLs are always derived from a stripped base path instead.
const IMAGE_ROUTE_RE = /\/(?:images?\/generations?|image_generation|generations?)$/i;
const CHAT_ROUTE_RE = /\/(?:chat\/completions|completions|responses|text\/chatcompletion_v\d+|chatcompletion_v\d+)$/i;
const VERSION_SEGMENT_RE = /^v\d+(?:\.\d+)?(?:beta\d*)?$/i;

function buildImageUrls(apiEndpoint) {
  const endpoint = String(apiEndpoint || '').trim();
  if (!endpoint) throw new Error('请先填写生图 API Endpoint');
  let url;
  try {
    url = new URL(endpoint);
  } catch (err) {
    throw new Error(`生图 Endpoint 格式不正确: ${endpoint}`, { cause: err });
  }
  const urls = [];
  const add = (candidate) => {
    const normalized = String(candidate || '').replace(/\/+$/, '');
    if (normalized && !urls.includes(normalized)) urls.push(normalized);
  };
  const path = url.pathname.replace(/\/+$/, '');
  const rawSegments = path.split('/').filter(Boolean);
  const isExplicitImageRoute = IMAGE_ROUTE_RE.test(path);
  const isChatRoute = CHAT_ROUTE_RE.test(path);
  const isVersionBase = rawSegments.length > 0 && VERSION_SEGMENT_RE.test(rawSegments[rawSegments.length - 1]);
  if (isExplicitImageRoute) add(endpoint);
  const basePath = isChatRoute ? path.replace(CHAT_ROUTE_RE, '') : path;
  const segments = basePath.split('/').filter(Boolean);
  const versionIndex = segments.findIndex((seg) => VERSION_SEGMENT_RE.test(seg));
  if (versionIndex >= 0) {
    add(`${url.origin}/${segments.slice(0, versionIndex + 1).join('/')}/images/generations`);
  }
  add(`${url.origin}/v1/images/generations`);
  add(`${url.origin}/images/generations`);
  // Keep custom proxy routes as a last resort, but never chat endpoints or bare bases.
  if (!isExplicitImageRoute && !isChatRoute && !isVersionBase && rawSegments.length > 0) add(endpoint);
  return urls;
}

function parseProviderError(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return { message: '', code: '' };
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    // Plain-text proxy errors are kept verbatim so the user still sees them.
    return { message: text.slice(0, 300), code: '' };
  }
  const error = parsed && typeof parsed === 'object' ? parsed.error : null;
  const message = error && typeof error === 'object'
    ? (error.message || '')
    : (typeof error === 'string' ? error : (parsed && parsed.message) || '');
  const code = error && typeof error === 'object'
    ? (error.code || (parsed && parsed.code) || '')
    : ((parsed && parsed.code) || '');
  return { message: String(message || text).slice(0, 300), code: String(code || '') };
}

// Resolve which endpoint / key / model an image request should use. The UI
// already sends concrete values, but saved settings act as fallbacks so direct
// IPC callers behave the same way.
function resolveImageConfig(params = {}, saved = {}) {
  const pick = (...values) => {
    for (const value of values) {
      const text = String(value ?? '').trim();
      if (text) return text;
    }
    return '';
  };
  const mode = params.mode === 'shared' || params.mode === 'independent'
    ? params.mode
    : (saved.imageConfigMode === 'shared' ? 'shared' : 'independent');

  if (mode === 'shared') {
    return {
      mode,
      endpoint: pick(params.imageEndpoint, saved.apiEndpoint),
      key: pick(params.imageKey, saved.apiKey),
      model: pick(params.imageModel, saved.modelName)
    };
  }
  return {
    mode,
    endpoint: pick(params.imageEndpoint, saved.imageApiEndpoint),
    key: pick(params.imageKey, saved.imageApiKey, saved.apiKey),
    model: pick(params.imageModel, saved.imageModel)
  };
}

function extractImageUrl(payload) {
  if (!payload || typeof payload !== 'object') return '';
  const first = Array.isArray(payload.data) ? payload.data[0] : null;
  if (first && typeof first === 'object') {
    if (first.url) return first.url;
    if (typeof first.image_url === 'string') return first.image_url;
    if (first.b64_json) return `data:image/png;base64,${first.b64_json}`;
  }
  const data = payload.data;
  if (data && !Array.isArray(data) && typeof data === 'object') {
    const urls = data.image_urls || data.urls;
    if (Array.isArray(urls) && urls[0]) return urls[0];
    if (data.url) return data.url;
    if (data.image_url) return data.image_url;
  }
  const image = Array.isArray(payload.images) ? payload.images[0] : null;
  if (typeof image === 'string') return image;
  if (image && typeof image === 'object') {
    if (typeof image.image_url === 'string') return image.image_url;
    if (image.image_url?.url) return image.image_url.url;
    if (image.url) return image.url;
    if (image.b64_json) return `data:image/png;base64,${image.b64_json}`;
  }
  if (typeof payload.url === 'string') return payload.url;
  if (typeof payload.image_url === 'string') return payload.image_url;
  return '';
}

const IMAGE_BODY_SIZE = '1024x1536';
const IMAGE_BODY_ASPECT = '2:3';
const IMAGE_RETRY_LIMIT = 3;
const IMAGE_RETRY_BASE_MS = 500;
const IMAGE_RETRY_MAX_DELAY_MS = 5000;
const imageBodyCache = new Map();

function buildImageBodies(modelName, prompt) {
  return [
    { model: modelName, prompt, n: 1, size: IMAGE_BODY_SIZE },
    { model: modelName, prompt, n: 1, aspect_ratio: IMAGE_BODY_ASPECT },
    { model: modelName, prompt, n: 1 },
    { model: modelName, prompt }
  ];
}

function resetImageBodyCache() {
  imageBodyCache.clear();
}

function imageCacheKey(url, modelName) {
  return `${url}|${modelName}`;
}

function bodyOrder(cacheKey, count) {
  const preferred = imageBodyCache.has(cacheKey) ? imageBodyCache.get(cacheKey) : 0;
  const order = [];
  for (let i = preferred; i < count; i += 1) order.push(i);
  for (let i = 0; i < preferred; i += 1) order.push(i);
  return order;
}

function abortError() {
  const err = new Error('已取消');
  err.name = 'AbortError';
  return err;
}

function waitForImageRetry(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal && signal.aborted) {
      reject(abortError());
      return;
    }
    let timer = null;
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    timer = setTimeout(() => {
      if (signal) signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
  });
}

function retryDelayMs(response, attempt) {
  const header = response && response.headers && typeof response.headers.get === 'function'
    ? response.headers.get('retry-after')
    : '';
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(seconds * 1000, IMAGE_RETRY_MAX_DELAY_MS);
  }
  return IMAGE_RETRY_BASE_MS * (2 ** attempt);
}

async function discardResponse(response) {
  try {
    await response.text();
  } catch (err) {
    console.warn('Discarding rejected image response failed:', err.message || err);
  }
}

// Retries transient failures (429 / 5xx / network errors) with exponential
// backoff. Timeouts and caller aborts fail fast so one bad URL cannot stall a
// whole batch for minutes. Non-retryable HTTP errors return immediately.
async function postImageRequest(url, body, key, signal) {
  for (let attempt = 0; attempt < IMAGE_RETRY_LIMIT; attempt += 1) {
    const isLastAttempt = attempt === IMAGE_RETRY_LIMIT - 1;
    let response;
    try {
      response = await fetchWithTimeout(url, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      }, 120000, signal);
    } catch (err) {
      if (signal && signal.aborted) throw err;
      if (err && err.name === 'AbortError') throw err;
      if (isLastAttempt) throw err;
      console.warn(`Image request failed (attempt ${attempt + 1}/${IMAGE_RETRY_LIMIT}), retrying: ${err.message || err}`);
      await waitForImageRetry(retryDelayMs(null, attempt), signal);
      continue;
    }
    if (response.ok) {
      const payload = await response.json();
      return { ok: true, imageUrl: extractImageUrl(payload), payload };
    }
    const transient = response.status === 429 || response.status >= 500;
    if (transient && !isLastAttempt) {
      await discardResponse(response);
      await waitForImageRetry(retryDelayMs(response, attempt), signal);
      continue;
    }
    return { ok: false, status: response.status, ...parseProviderError(await response.text()) };
  }
  return { ok: false, status: 0, message: '生图请求多次重试仍失败', code: '' };
}

// Tries one candidate URL: walks optional-parameter body variants (portrait
// size → aspect ratio → n only → minimal), remembering the first variant the
// gateway accepts so later pages skip rejected probes. Returns a final result
// for success / auth failure, or null to move on to the next URL.
async function tryImageEndpoint(url, modelName, prompt, key, failures, signal) {
  const cacheKey = imageCacheKey(url, modelName);
  const bodies = buildImageBodies(modelName, prompt);
  const order = bodyOrder(cacheKey, bodies.length);
  for (let position = 0; position < order.length; position += 1) {
    const bodyIndex = order[position];
    let res;
    try {
      res = await postImageRequest(url, bodies[bodyIndex], key, signal);
    } catch (err) {
      if (signal && signal.aborted) return { success: false, canceled: true, error: '已取消' };
      failures.push({ url, status: 0, message: err.message || String(err), code: '' });
      return null;
    }
    if (res.ok) {
      imageBodyCache.set(cacheKey, bodyIndex);
      if (res.imageUrl) return { success: true, imageUrl: res.imageUrl };
      return { success: false, fatal: true, error: `响应中未找到图片地址: ${JSON.stringify(res.payload).slice(0, 200)}` };
    }
    if (res.status === 401 || res.status === 403) {
      return { success: false, fatal: true, error: `API ${res.status}: API Key 无效或无生图权限` };
    }
    if (res.status === 400 || res.status === 422) {
      if (imageBodyCache.get(cacheKey) === bodyIndex) imageBodyCache.delete(cacheKey);
      if (position === order.length - 1) {
        failures.push({ url, status: res.status, message: res.message, code: res.code });
      }
      continue;
    }
    failures.push({ url, status: res.status, message: res.message, code: res.code });
    return null;
  }
  return null;
}

function summarizeImageFailures(failures) {
  if (failures.length === 0) return { success: false, error: '生图请求失败：没有可用的生图地址' };
  const primary = failures.find((item) => item.status === 400 || item.status === 422) || failures[0];
  const prefix = primary.status ? `API ${primary.status}: ` : '';
  const hint = '请确认图像模型支持生图接口（如 gpt-image-1 / image-01），且所用网关提供 OpenAI images/generations 接口；对话类网关请在设置中改用「本地生图」。';
  return {
    success: false,
    fatal: [0, 400, 422].includes(primary.status),
    error: `${prefix}${primary.message || '未知错误'}。${hint}`
  };
}

async function generateImage(prompt, apiEndpoint, model, apiKey, signal) {
  const key = String(apiKey || '').trim();
  if (!key) return { success: false, fatal: true, error: '缺少 API Key，请先在设置中填写并保存' };
  const modelName = String(model || 'MiniMax-Image-01').trim();
  if (/^sk-[A-Za-z0-9_-]{16,}$/.test(modelName)) {
    return { success: false, fatal: true, error: '图像模型填写有误：看起来是 API Key，请填写模型名称（如 gpt-image-1 / image-01）' };
  }

  const failures = [];
  for (const url of buildImageUrls(apiEndpoint)) {
    if (signal && signal.aborted) return { success: false, canceled: true, error: '已取消' };
    const outcome = await tryImageEndpoint(url, modelName, prompt, key, failures, signal);
    if (outcome && outcome.canceled) return outcome;
    if (outcome) return outcome;
  }
  return summarizeImageFailures(failures);
}

function buildModelsUrls(apiEndpoint) {
  const endpoint = String(apiEndpoint || '').trim();
  if (!endpoint) throw new Error('请先填写 API Endpoint');
  let url;
  try {
    url = new URL(endpoint);
  } catch (err) {
    throw new Error(`API Endpoint 格式不正确: ${endpoint}`, { cause: err });
  }
  const urls = [];
  const add = (candidate) => {
    const normalized = candidate.replace(/\/+$/, '');
    if (normalized && !urls.includes(normalized)) urls.push(normalized);
  };

  const stripped = endpoint.replace(
    /\/(?:chat\/completions|completions|text\/chatcompletion_v\d+|responses)(?:\?.*)?$/i,
    '/models'
  );
  if (stripped !== endpoint) add(stripped);
  if (/\/models\/?$/i.test(endpoint)) add(endpoint);

  const segments = url.pathname.split('/').filter(Boolean);
  const versionIndex = segments.findIndex((seg) => /^v\d+(?:\.\d+)?(?:beta\d*)?$/i.test(seg));
  if (versionIndex >= 0) {
    add(`${url.origin}/${segments.slice(0, versionIndex + 1).join('/')}/models`);
  }
  add(`${url.origin}/v1/models`);
  add(`${url.origin}/models`);
  return urls;
}

function extractModelIds(payload) {
  const source = Array.isArray(payload)
    ? payload
    : (Array.isArray(payload?.data) ? payload.data : payload?.models);
  if (!Array.isArray(source)) return [];
  const ids = source
    .map((item) => {
      if (typeof item === 'string') return item;
      if (!item || typeof item !== 'object') return '';
      return item.id || item.model || item.name || '';
    })
    .map((id) => String(id).trim())
    .filter(Boolean);
  return Array.from(new Set(ids)).sort((a, b) => a.localeCompare(b));
}

async function listModels(apiEndpoint, apiKey) {
  const key = String(apiKey || '').trim();
  if (!key) throw new Error('请先填写 API Key');
  const urls = buildModelsUrls(apiEndpoint);
  const failures = [];

  for (const url of urls) {
    try {
      const response = await fetchWithTimeout(url, {
        method: 'GET',
        headers: { 'Authorization': `Bearer ${key}`, 'Accept': 'application/json' }
      }, MODELS_TIMEOUT_MS);
      if (response.status === 401 || response.status === 403) {
        const authError = new Error(`API ${response.status}: API Key 无效或无权限`);
        authError.code = 'AUTH';
        throw authError;
      }
      if (!response.ok) {
        const detail = (await response.text()).slice(0, 160);
        failures.push(`${url} -> HTTP ${response.status}${detail ? ` ${detail}` : ''}`);
        continue;
      }
      const models = extractModelIds(await response.json());
      if (models.length === 0) {
        failures.push(`${url} -> 未返回可用模型`);
        continue;
      }
      return models;
    } catch (err) {
      if (err.code === 'AUTH') throw err;
      failures.push(`${url} -> ${err.message || err}`);
    }
  }
  throw new Error(`获取模型列表失败：${failures[0] || '未知错误'}`);
}

module.exports = {
  MAX_REFERENCE_CHARS,
  REASONING_EFFORT_VALUES,
  buildChatRequestBody,
  generateContent,
  buildOutlinePrompt,
  buildReferenceSection,
  buildThemePrompt,
  recommendTheme,
  repairContent,
  buildRepairPrompt,
  parseOutlineReply,
  revisePage,
  buildRevisePrompt,
  parseRevisedPage,
  generateImage,
  buildImageBodies,
  resetImageBodyCache,
  listModels,
  buildModelsUrls,
  extractModelIds,
  buildImageUrls,
  extractImageUrl,
  parseProviderError,
  resolveChatEndpoint,
  resolveImageConfig
};