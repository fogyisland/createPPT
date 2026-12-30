// Visual critique of the rendered slides.
//
// The text audit (slide-qa.js) and the narrative critic (narrative-critic.js)
// both look at the outline. This one looks at what the deck actually looks
// like: the slides are rendered by the same code the export uses and shown to
// a model that can see them, so a page that is unreadable, badly balanced or
// visually inconsistent is caught before the deck leaves the app.
//
// The model has to support vision. If it does not, the API says so and the
// feature reports it instead of failing silently.

const VISUAL_CHECKLIST = [
  '文字是否溢出、被裁切或与背景对比不足',
  '页面是否留白失衡（内容挤在一侧或过于稀疏）',
  '标题层级是否清楚，图表与正文是否比例协调',
  '相邻页的版式与配色是否明显重复',
  '图表的坐标轴、图例与数值标签是否可读'
];

function buildVisualCritiquePrompt(topic, shots, pageCount) {
  const list = shots.map((shot) => `第 ${shot.page} 页：${shot.title}`).join('\n');
  return `下面是同一份演示的 ${shots.length} 张幻灯片截图（按顺序）。逐页检查视觉质量，只指出**看得见的**问题，不要夸奖。

主题：${topic || '（未命名）'}
页面：
${list}

检查清单：
${VISUAL_CHECKLIST.map((rule, index) => `${index + 1}. ${rule}`).join('\n')}

只输出合法 JSON：
{"issues":[{"page":页码,"severity":"high|medium|low","message":"问题一句话"}],"verdict":"pass|revise"}
没问题就返回 {"issues":[],"verdict":"pass"}。页码必须是上面列表里的页码（共 ${pageCount} 页）。`;
}

function parseVisualCritique(text, pageCount) {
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

module.exports = {
  VISUAL_CHECKLIST,
  buildVisualCritiquePrompt,
  parseVisualCritique
};
