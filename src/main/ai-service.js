const MODELS_TIMEOUT_MS = 15000;
const { log } = require('./log');
const { THEMES } = require('./themes');
const { describeThemeGuides } = require('./theme-guide');
const {
  CORE_THEORY_SKILL, COMPACT_LAYOUT_SKILL, COMPACT_COPY_RULES,
  compactMotifList, compactDiagramList, buildChapterRule, describeStructureSkill,
  describeDensity, DEFAULT_DENSITY
} = require('./ppt-skill');
const { normalizeOutlinePlan, normalizePage } = require('./outline-schema');
const {
  buildCommitmentPrompt,
  buildCritiquePrompt,
  parseCommitment,
  parseCritique,
  criticPages
} = require('./narrative-critic');
const { buildVisualCritiquePrompt, parseVisualCritique } = require('./visual-critic');
const { buildExportPayload, captureSlides } = require('./export-service');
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
    ? `共${text.length}字，取前 ${MAX_REFERENCE_CHARS} 字节选`
    : `共${text.length}字`;
  return `\n\n【参考资料】${name}（${count}）
要求：仅引用资料中的事实与数据，不得编造或改动数字；提炼为观点与要点，不整段照抄；与主题冲突时以主题为准。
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

function buildOutlinePrompt(topic, pages, directionId = DEFAULT_DIRECTION_ID, reference = null, language = 'auto', density = DEFAULT_DENSITY) {
  const direction = getDirection(directionId);
  const referenceSection = buildReferenceSection(reference);
  return `你是咨询公司 PPT 策划总监，围绕主题为「${direction.label}」策划刚好 ${pages} 页的演示文稿。

主题：${topic}
${describeDirection(direction.id)}
${describeDensity(density)}

${CORE_THEORY_SKILL}
${describeStructureSkill(direction.id, topic, pages)}
分节要求：${buildChapterRule(pages)}

只输出合法 JSON（无代码块/多余文字）：
{"title":"主标题(12-24字)","outline":[{"page":1,"title":"主题封面标题","summary":"副标题/核心定位","content":[],"notes":"开场白","visual":"<按本页语义选一个母题id>"},{"page":2,"title":"按Skill安排的开篇页标题（如核心结论/痛点场景/总览或目录）","summary":"一句话判断(18-42字)","content":["要点1(14-36字)","要点2"],"notes":"口语备注","visual":"<按本页语义选一个母题id>"},{"page":3,"title":"结论式页标题或第一部分章节名","summary":"一句话判断","content":["要点1","要点2","要点3"],"notes":"口语备注","visual":"<按本页语义选一个母题id>"}]}

硬性约束：
1. outline 恰好 ${pages} 页，page 从 1 连续编号；不强制固定开头或固定目录页，按上述 Skill 与用户特别要求灵活编排，相邻页面的形态必须错开。
2. ${COMPACT_COPY_RULES}
3. ${COMPACT_LAYOUT_SKILL}
4. ${compactMotifList()}；visual 的取值必须与该页内容语义一致（封面与目录页按整套 PPT 的主题选），相邻两页的 visual 不得相同。
5. ${compactDiagramList()}；相邻两页不要重复同一种 diagram.kind。
6. 语言：${describeLanguage(language, topic).promptLine}${referenceSection}`;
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
  // THEMES is a plain object literal: "constructor" would resolve to
  // Object.prototype.constructor and pass this check.
  if (!Object.hasOwn(THEMES, themeId)) throw new Error(`AI 推荐的配色主题不存在：${themeId || '空'}`);
  return { themeId, reason: String(parsed.reason || '').trim().slice(0, 60) };
}

// The content of a message is either plain text or, when the caller passes
// images, the multimodal form the OpenAI compatible protocol expects:
// [{"type":"text",...},{"type":"image_url","image_url":{"url":"data:..."}}]
function buildMessageContent(prompt, images) {
  const list = Array.isArray(images) ? images.filter((image) => typeof image === 'string' && image) : [];
  if (list.length === 0) return prompt;
  return [
    { type: 'text', text: String(prompt || '') },
    ...list.map((image) => ({ type: 'image_url', image_url: { url: image } }))
  ];
}

function buildChatRequestBody({ modelName, prompt, maxTokens, temperature, reasoningEffort, images }) {
  const body = {
    model: modelName,
    messages: [{ role: 'user', content: buildMessageContent(prompt, images) }],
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
async function requestChatReply({ prompt, apiKey, apiEndpoint, modelName, temperature, maxTokens, timeoutMs, reasoningEffort, images }) {
  const endpoint = resolveChatEndpoint(apiEndpoint);
  const headers = {
    'Authorization': `Bearer ${apiKey}`,
    'Content-Type': 'application/json'
  };
  const send = (effort) => fetchWithTimeout(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(buildChatRequestBody({ modelName, prompt, maxTokens, temperature, reasoningEffort: effort, images }))
  }, timeoutMs);
  let response = await send(reasoningEffort);
  if (!response.ok && REASONING_EFFORT_VALUES.has(reasoningEffort)
    && (response.status === 400 || response.status === 422)) {
    log.warn(`Chat endpoint rejected reasoning_effort=${reasoningEffort} (HTTP ${response.status}), retrying without it`);
    try { await response.text(); } catch (err) { log.warn('Discarding rejected chat response failed:', err.message || err); }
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
  if (repairs.length > 0) log.warn('Outline normalisation repairs:', repairs);
  return { ok: true, content, partial: Boolean(extracted.partial) };
}

function isUsablePlan(parsed, pages) {
  if (!parsed || !parsed.ok || parsed.partial) return false;
  const list = parsed.content && parsed.content.outline;
  if (!Array.isArray(list) || list.length === 0) return false;
  return !(Number.isFinite(pages) && pages > 0 && list.length < pages);
}

async function generateContent(topic, pages, apiKey, apiEndpoint, modelName, temperature, maxTokens, direction, reference, language = 'auto', reasoningEffort = DEFAULT_REASONING_EFFORT, density = DEFAULT_DENSITY) {
  const baseBudget = maxTokens || 4000;
  const request = {
    prompt: buildOutlinePrompt(topic, pages, direction, reference, language, density),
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
    log.warn('Outline retry failed, using first reply:', err.message || err);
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

function buildRepairPrompt(topic, pages, warnings, direction, language = 'auto', density = DEFAULT_DENSITY) {
  return `修复质检标出的页面，保持原观点与事实不变，勿编造数据。
主题：${topic || '未命名演示'}｜${directionLine(direction)}
待修页面：${JSON.stringify(pages, null, 2)}
问题：\n${warnings.map((warning) => `- ${warning}`).join('\n')}
要求：只输出 JSON 数组 [{"page":页码,"title":"标题","summary":"主旨","content":["要点"],"notes":"备注","visual":"母题id"}]；${COMPACT_COPY_RULES} ${describeDensity(density)} 保留「数值|说明」「类别|数值」「|表格行」「第一阶段 …」「对象：说明」写法；${compactMotifList()}；逐一消除问题且页码一致；语言：${describeLanguage(language, topic).promptLine}`;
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
      visual: patch.visual ?? base.visual,
      diagram: patch.diagram ?? base.diagram
    };
  });
  return merged;
}

// QA-driven repair loop: only pages named in the audit warnings are sent back
// to the model, their patches are merged into the plan, then the whole outline
// is audited again to report what (if anything) still needs attention.
async function repairContent({ topic, content, apiKey, apiEndpoint, modelName, temperature, maxTokens, direction, language = 'auto', reasoningEffort = DEFAULT_REASONING_EFFORT, density = DEFAULT_DENSITY }) {
  if (!String(apiKey || '').trim()) throw new Error('请先在「模型服务」中填写 API Key');
  const outline = Array.isArray(content && content.outline) ? content.outline : [];
  const warnings = auditOutline(outline, { density });
  if (warnings.length === 0) {
    return { content, repaired: false, warnings: [], repairedPages: [] };
  }
  const flagged = collectFlaggedPages(warnings, outline.length);
  const pages = flagged.map((index) => ({ page: index + 1, ...outline[index], visual: outline[index].visual || '' }));
  const reply = await requestChatContent({
    prompt: buildRepairPrompt(topic, pages, warnings, direction, language, density),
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
  if (repairs.length > 0) log.warn('Repair normalisation repairs:', repairs);
  const remaining = auditOutline(plan.outline, { density });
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
function buildRevisePrompt(topic, page, pageNum, instruction, direction, language = 'auto', density = DEFAULT_DENSITY) {
  const current = {
    title: page.title || '',
    summary: page.summary || '',
    content: Array.isArray(page.content) ? page.content : [],
    notes: page.notes || '',
    visual: page.visual || '',
    ...(page.diagram ? { diagram: page.diagram } : {})
  };
  return `只改写第 ${pageNum} 页，保持未提及的事实与数据一致，勿编造新数据。
主题：${topic || '未命名演示'}｜${directionLine(direction)}
当前内容：${JSON.stringify(current, null, 2)}
修改要求：${instruction}
要求：只输出 JSON 对象 {"title":"标题","summary":"主旨","content":["要点"],"notes":"备注","visual":"母题id"}；${COMPACT_COPY_RULES} ${describeDensity(density)} 保留「数值|说明」「类别|数值」「|表格行」「第一阶段 …」「对象：说明」写法；${compactMotifList()}；${compactDiagramList()}；语言：${describeLanguage(language, topic).promptLine}`;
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
    visual: rawMotif,
    diagram: parsed.diagram ?? base.diagram
  }, Math.max(0, pageNum - 1), repairs);
  page.page = pageNum;
  if (repairs.length > 0) log.warn('Page revision normalisation repairs:', repairs);
  return page;
}

async function revisePage({ topic, page, pageNum, instruction, apiKey, apiEndpoint, modelName, temperature, maxTokens, direction, language = 'auto', reasoningEffort = DEFAULT_REASONING_EFFORT, density = DEFAULT_DENSITY }) {
  if (!String(apiKey || '').trim()) throw new Error('请先在「模型服务」中填写 API Key');
  const request = String(instruction || '').trim();
  if (!request) throw new Error('请先填写这一页的修改要求');
  if (!page || typeof page !== 'object') throw new Error('缺少需要改写的页面内容');
  const number = Number.isInteger(pageNum) && pageNum > 0 ? pageNum : 1;
  const reply = await requestChatContent({
    prompt: buildRevisePrompt(topic, page, number, request, direction, language, density),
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

// Deck-level critique: what is the deck arguing, and do the pages support it?
// Two cheap calls on a small model; the pages it names can be fed into the
// existing repair loop.
async function critiqueOutline({ topic, content, apiKey, apiEndpoint, modelName, reasoningEffort = DEFAULT_REASONING_EFFORT }) {
  if (!String(apiKey || '').trim()) throw new Error('请先在「模型服务」中填写 API Key');
  const outline = Array.isArray(content && content.outline) ? content.outline : [];
  if (outline.length < 3) throw new Error('页数太少，叙事体检至少需要 3 页');

  const commitmentReply = await requestChatContent({
    prompt: buildCommitmentPrompt(topic, outline),
    apiKey,
    apiEndpoint,
    modelName,
    temperature: 0.2,
    maxTokens: 900,
    timeoutMs: 45000,
    reasoningEffort
  });
  const commitment = parseCommitment(commitmentReply);

  const critiqueReply = await requestChatContent({
    prompt: buildCritiquePrompt(topic, outline, commitment),
    apiKey,
    apiEndpoint,
    modelName,
    temperature: 0.3,
    maxTokens: 1600,
    timeoutMs: 60000,
    reasoningEffort
  });
  const critique = parseCritique(critiqueReply, outline.length);
  return {
    commitment,
    ...critique,
    pages: criticPages(critique.issues, outline.length)
  };
}

// Visual critique: the slides are rendered by the export machinery and shown
// to a model that can see them. Needs a vision capable chat endpoint.
async function critiqueVisuals({ topic, content, apiKey, apiEndpoint, modelName, reasoningEffort = DEFAULT_REASONING_EFFORT, themeId, customPrimary, customTheme, themeMode, diagramStyle, onProgress }) {
  if (!String(apiKey || '').trim()) throw new Error('请先在「模型服务」中填写 API Key');
  const outline = Array.isArray(content && content.outline) ? content.outline : [];
  if (outline.length < 2) throw new Error('页数太少，视觉体检至少需要 2 页');

  const payload = buildExportPayload({
    content,
    themeId,
    customPrimary,
    customTheme,
    themeMode,
    topic,
    images: {},
    language: 'auto',
    diagramStyle
  });
  const shots = await captureSlides(payload, { onProgress });
  if (shots.length === 0) throw new Error('没有可检查的页面');

  const reply = await requestChatContent({
    prompt: buildVisualCritiquePrompt(topic, shots, shots.length),
    images: shots.map((shot) => shot.dataUrl),
    apiKey,
    apiEndpoint,
    modelName,
    temperature: 0.3,
    maxTokens: 1600,
    timeoutMs: 120000,
    reasoningEffort
  });
  return { ...parseVisualCritique(reply, shots.length), shots: shots.length };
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
    log.warn('Discarding rejected image response failed:', err.message || err);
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
      log.warn(`Image request failed (attempt ${attempt + 1}/${IMAGE_RETRY_LIMIT}), retrying: ${err.message || err}`);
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

function buildDynamicSvgPrompt({ topic = '', page = null, theme = null, style = 'auto' } = {}) {
  const safePage = page && typeof page === 'object' ? page : {};
  const safeTheme = theme && typeof theme === 'object' ? theme : {};
  const title = String(safePage.title || topic || '演示文稿').trim();
  const summary = String(safePage.summary || '').trim();
  const bullets = (Array.isArray(safePage.content) ? safePage.content : [])
    .map((item) => (typeof item === 'string' ? item : (item && item.text) || ''))
    .map((text) => String(text).trim())
    .filter(Boolean)
    .slice(0, 4);
  const primary = `#${String(safeTheme.primary || '1E3A8A').replace(/^#/, '')}`;
  const secondary = `#${String(safeTheme.secondary || '0F172A').replace(/^#/, '')}`;
  const accent = `#${String(safeTheme.accent || '38BDF8').replace(/^#/, '')}`;
  const bg = `#${String(safeTheme.bg || '0B1220').replace(/^#/, '')}`;
  return `你是资深矢量插画与信息图设计师，请为演示文稿页面直接创作一幅独一无二的 SVG 矢量配图。

页面主题：${title}
${summary ? `核心观点：${summary}` : ''}
${bullets.length > 0 ? `关键要点：${bullets.join('；')}` : ''}
视觉风格倾向：${style || '现代 3D 几何与编辑风信息图'}
配色规范：主色 ${primary}、辅助色 ${secondary}、点缀高光 ${accent}、背景基调 ${bg}

硬性要求：
1. 只输出一个合法的 <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1200" width="100%" height="100%">...</svg> 代码，不要输出任何 Markdown 代码块或解释文字。
2. 画面中严禁包含任何 <script>、<foreignObject>、<iframe>、外部图片/URL、事件属性（on*）或复杂大段文字（最多可用简短数字/图标/符号）。
3. 必须使用丰富的分层几何造型（如渐变、阴影滤镜、立体透视、曲线路径、多面体、符号隐喻），禁止只画几个简单矩形或圆圈。
4. 竖版构图（1000x1200），主体居中且四周保留至少 12% 的安全边距，确保视觉冲击力与高级质感。`;
}

function extractSafeSvg(rawText) {
  const raw = String(rawText || '').trim();
  const match = raw.match(/<svg\b[^>]*>[\s\S]*?<\/svg>/i);
  if (!match) return '';
  let svg = match[0]
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject\b[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<iframe\b[\s\S]*?<\/iframe>/gi, '')
    .replace(/<image\b[^>]*>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/https?:\/\/(?!www\.w3\.org\/2000\/svg)[^\s"'<>)]+/gi, '');
  if (!/<svg\b/i.test(svg) || !/<\/svg>/i.test(svg)) return '';
  if (!/viewBox=/i.test(svg)) {
    svg = svg.replace(/<svg\b/i, '<svg viewBox="0 0 1000 1200"');
  }
  return svg;
}

async function generateDynamicSvg({ apiEndpoint, apiKey, modelName, topic = '', page = null, theme = null, style = 'auto', reasoningEffort = DEFAULT_REASONING_EFFORT } = {}) {
  if (!apiKey || !apiEndpoint || !modelName) return null;
  const prompt = buildDynamicSvgPrompt({ topic, page, theme, style });
  const reply = await requestChatContent({
    prompt,
    apiKey,
    apiEndpoint,
    modelName,
    temperature: 0.75,
    maxTokens: 3600,
    timeoutMs: 45000,
    reasoningEffort
  });
  const svg = extractSafeSvg(reply);
  return svg || null;
}

module.exports = {
  REASONING_EFFORT_VALUES,
  buildChatRequestBody,
  generateContent,
  buildOutlinePrompt,
  buildMessageContent,
  buildThemePrompt,
  recommendTheme,
  buildDynamicSvgPrompt,
  extractSafeSvg,
  generateDynamicSvg,
  repairContent,
  buildRepairPrompt,
  revisePage,
  critiqueOutline,
  critiqueVisuals,
  buildRevisePrompt,
  parseRevisedPage,
  generateImage,
  listModels,
  buildModelsUrls,
  extractModelIds,
  buildImageUrls,
  extractImageUrl,
  resolveChatEndpoint,
  resolveImageConfig
};