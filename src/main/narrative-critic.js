// Deck-level critique of the outline.
//
// The QA audit (slide-qa.js) checks one page at a time: title length, bullet
// count, placeholder text. Nothing checks whether the deck as a whole argues
// anything: whether slide 3 supports the thesis of slide 1, whether the
// narrative spine (背景 → 冲突 → 方案 → 证据 → 决策) is present, whether the
// same point is made three times.
//
// The critic runs in two steps: it first states what the deck is trying to
// prove (the "commitment"), then it judges the pages against that commitment
// and a checklist. The pages it names can be fed into the existing repair
// loop, so a critique becomes a rewrite rather than just a warning.

// The checklist, kept short enough to stay cheap: the critic looks for the
// failures that make a deck read as a list of facts rather than an argument.
const NARRATIVE_RUBRIC = [
  '论点是否在开头明确说出，并在结尾被回收',
  '叙事主线是否完整：背景 / 问题 → 方案 → 证据 → 行动',
  '每一页是否在支撑上一页的论断，而不是各说各话',
  '是否有"所以呢"：结论、决策请求或下一步行动',
  '同一个论点是否被重复陈述',
  '证据与论断之间是否跳跃（缺少支撑）'
];

function outlineDigest(outline) {
  const pages = Array.isArray(outline) ? outline : [];
  return pages.map((page, index) => {
    const items = Array.isArray(page && page.content) ? page.content : [];
    const bullets = items.slice(0, 4).map((item) => String(item || '').trim()).filter(Boolean);
    return [
      `第 ${index + 1} 页`,
      `标题：${String((page && page.title) || '').trim()}`,
      `主旨：${String((page && page.summary) || '').trim()}`,
      bullets.length ? `要点：${bullets.join('；')}` : '要点：（无）'
    ].join(' | ');
  }).join('\n');
}

function buildCommitmentPrompt(topic, outline) {
  return `阅读下面这份演示大纲，用一句话写出它**到底要证明什么**（论点），并给出叙事主线与每页承担的论证角色。

主题：${topic || '（未命名）'}

大纲：
${outlineDigest(outline)}

只输出合法 JSON：
{"thesis":"这份演示要证明的核心论断（一句话）","spine":["背景","问题","方案","证据","行动"],"roles":["第 1 页：封面，交代…","第 2 页：…"],"gaps":["缺少的环节，如：缺少行动页"]}`;
}

function buildCritiquePrompt(topic, outline, commitment) {
  const contract = commitment && typeof commitment === 'object' ? commitment : {};
  const thesis = String(contract.thesis || '').trim();
  const spine = Array.isArray(contract.spine) ? contract.spine.join(' → ') : '';
  const gaps = Array.isArray(contract.gaps) ? contract.gaps.join('；') : '';
  return `你是演示的叙事审稿人。逐页检查下面这份大纲是否真的论证了论点，只指出**能改的问题**，不要夸奖。

论点：${thesis || '（未声明，请代为指出）'}
叙事主线：${spine || '（未声明）'}
缺口：${gaps || '（无）'}

检查清单：
${NARRATIVE_RUBRIC.map((rule, index) => `${index + 1}. ${rule}`).join('\n')}

大纲：
${outlineDigest(outline)}

只输出合法 JSON：
{"issues":[{"page":页码,"severity":"high|medium|low","message":"问题一句话"}],"verdict":"pass|revise"}
只报有据可依的问题；没问题就返回 {"issues":[],"verdict":"pass"}。`;
}

function parseCommitment(text) {
  const match = String(text || '').match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[0]);
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      thesis: String(parsed.thesis || '').trim(),
      spine: Array.isArray(parsed.spine) ? parsed.spine.map((item) => String(item || '').trim()).filter(Boolean) : [],
      roles: Array.isArray(parsed.roles) ? parsed.roles.map((item) => String(item || '').trim()).filter(Boolean) : [],
      gaps: Array.isArray(parsed.gaps) ? parsed.gaps.map((item) => String(item || '').trim()).filter(Boolean) : []
    };
  } catch {
    return null;
  }
}

function parseCritique(text, pageCount) {
  const match = String(text || '').match(/\{[\s\S]*\}/);
  if (!match) return { verdict: 'unknown', issues: [] };
  let parsed;
  try {
    parsed = JSON.parse(match[0]);
  } catch {
    return { verdict: 'unknown', issues: [] };
  }
  if (!parsed || typeof parsed !== 'object') return { verdict: 'unknown', issues: [] };
  const issues = (Array.isArray(parsed.issues) ? parsed.issues : [])
    .map((issue) => {
      if (!issue || typeof issue !== 'object') return null;
      const page = Number(issue.page);
      const message = String(issue.message || '').trim();
      if (!message) return null;
      const severity = ['high', 'medium', 'low'].includes(issue.severity) ? issue.severity : 'medium';
      return {
        // A page outside the deck cannot be repaired.
        page: Number.isFinite(page) && page >= 1 && page <= pageCount ? page : 0,
        severity,
        message
      };
    })
    .filter(Boolean);
  return {
    verdict: ['pass', 'revise'].includes(parsed.verdict) ? parsed.verdict : (issues.length ? 'revise' : 'pass'),
    issues
  };
}

// The pages the critic named, so they can go into the repair loop.
function criticPages(issues, pageCount) {
  const pages = new Set();
  for (const issue of issues || []) {
    if (issue && issue.page >= 1 && issue.page <= pageCount) pages.add(issue.page - 1);
  }
  return [...pages].sort((a, b) => a - b);
}

module.exports = {
  NARRATIVE_RUBRIC,
  outlineDigest,
  buildCommitmentPrompt,
  buildCritiquePrompt,
  parseCommitment,
  parseCritique,
  criticPages
};
