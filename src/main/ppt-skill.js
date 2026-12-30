// Built-in low-token PPT Skill library. Encodes consulting-grade outline &
// slide-copying rules in compact DSL notation, plus adaptive opening/structure
// strategies driven by scenario Skill and user requirements instead of a rigid
// "Cover -> TOC -> Chapter" template.
const { describeMotifGuides } = require('./visual-art');
const { describeDiagramKinds } = require('./diagram-engine');
const { describeInfographicTemplates } = require('./infographic-catalog');

const CORE_THEORY_SKILL = [
  '【演示文稿理论框架】开头—主体—结尾，结论先行、以上统下、逻辑递进、首尾呼应；每页仅1个论点，标题即结论。',
  '开头：第1页为主题封面（summary写副标题/核心定位）；第2页起不固定套用「目录」，应按所匹配的场景 Skill 与用户特别要求灵活安排（可直接抛核心结论、痛点场景、关键数据总览、金句开篇，或在长篇正式汇报中设目录导览）。',
  '主体：有节才有重点，按叙事逻辑推进；中长篇可设「第X部分 章节名」章节页（summary写核心议题，content写1-3条子议题）统筹1-4个内容页，短篇可直接以内容页展开。',
  '结尾：根据场景收束（如「总结与行动」「核心诉求」「致谢与Q&A」等），如需独立结束页可写入最后一页（如 title="Thanks"，content=[]）。'
].join('\n');

const SKILL_STRATEGIES = {
  executive: {
    opening: '封面后第2页直接给「执行摘要 / 核心判断」（用数据卡或要点亮出结论与拍板事项），不强行放空目录；8页以上正式汇报可按需加目录。',
    closing: '末段落到「决策请求与资源/下一步」，结束页可简洁致谢。'
  },
  review: {
    opening: '封面后第2页先给「阶段总览 / 核心成绩单」（用关键指标卡对比目标与结果），再进入亮点、归因与改进。',
    closing: '末段聚焦「下阶段行动计划与关键抓手」。'
  },
  training: {
    opening: '封面后第2页用「为什么学 / 痛点与学习收益」引发共鸣，第3页起再按课程模块或步骤示范展开。',
    closing: '末段用「实操清单 / 练习任务」收尾，便于学员照着做。'
  },
  pitch: {
    opening: '封面后第2页直接抛「市场痛点 / 颠覆性机会 / 一句话愿景」，禁止放传统目录页，用故事张力开局。',
    closing: '末段明确「融资/合作诉求与里程碑」，有力收束。'
  },
  launch: {
    opening: '封面后第2页用「用户痛点场景」或「核心悬念/金句」切入，紧接产品亮相与核心卖点，不放传统目录与枯燥总结。',
    closing: '末段以「价格/发布节奏与行动号召（CTA）」收尾。'
  },
  academic: {
    opening: '封面后第2页可按篇幅安排「研究问题与核心发现」或「目录/研究框架」，突出研究缺口与科学严谨性。',
    closing: '末段呈现「结论、局限与未来展望」，末页可为致谢/Q&A。'
  },
  proposal: {
    opening: '封面后第2页直击「立项必要性与核心目标」，长方案（≥8页）可加目录导览，确保边界、进度与风险清晰。',
    closing: '末段汇总「预算资源、风险对策与预期收益」。'
  },
  marketing: {
    opening: '封面后第2页用「行业趋势钩子」或「品牌主张金句」开篇，不放呆板目录，快速建立价值认同。',
    closing: '末段给出「合作政策与下一步行动号召」。'
  }
};

function selectOpeningStrategy(directionId = 'auto', topic = '', pages = 8) {
  const key = String(directionId || 'auto').trim();
  if (SKILL_STRATEGIES[key]) return SKILL_STRATEGIES[key];
  const text = String(topic || '').toLowerCase();
  const count = Number(pages) || 8;
  if (/(路演|融资|pitch|发布|新品|品牌|宣讲|营销|招商)/.test(text)) {
    return /(发布|新品)/.test(text) ? SKILL_STRATEGIES.launch : SKILL_STRATEGIES.pitch;
  }
  if (/(复盘|述职|总结|年终|季度)/.test(text)) return SKILL_STRATEGIES.review;
  if (/(培训|教学|课程|入门|教程|实战)/.test(text)) return SKILL_STRATEGIES.training;
  if (/(答辩|论文|课题|研究|实验)/.test(text)) return SKILL_STRATEGIES.academic;
  if (/(立项|方案|投标|招标|建设)/.test(text)) return SKILL_STRATEGIES.proposal;
  if (count <= 6) {
    return {
      opening: '短篇幅（≤6页）不设目录页，封面后第2页直接切入核心观点、关键痛点或总览数据。',
      closing: '末段紧凑收束核心行动或致谢。'
    };
  }
  return {
    opening: '根据主题气质决定第2页：故事/发布/路演类直接抛痛点或金句；汇报/方案类可用「核心摘要」或「目录导览」开篇。',
    closing: '末段根据场景用行动号召、决策请求或致谢自然收尾。'
  };
}

function describeStructureSkill(directionId = 'auto', topic = '', pages = 8) {
  const strategy = selectOpeningStrategy(directionId, topic, pages);
  return [
    '【Skill 结构编排判定】',
    `- 优先级最高：若用户主题或参考资料中指定了特定开头、结构或版式要求，必须严格优先按用户要求编排。`,
    `- 开篇安排：${strategy.opening}`,
    `- 收尾安排：${strategy.closing}`
  ].join('\n');
}

const COMPACT_LAYOUT_SKILL = [
  '版式语法（相邻页错开，禁只写标题或名词短语）：',
  '· 数据卡(2-4条): 数值|说明（如 85%|效率提升）',
  '· 图表(3-6条同单位): 类别|数值（含趋势/增长→折线图，占比/构成→饼图，余→柱图；无数据勿编造）',
  '· 表格页(1-6行,2-5列,第一行为表头): 列1|列2|列3',
  '· 流程(3-5条): 第一阶段 名称：说明 / Step 1 ...',
  '· 时间线页(2-5条): 2024年：说明 / 短期：说明',
  '· 分层架构页(2-5条): 标题含架构/体系，XX层：说明',
  '· 漏斗/金字塔页(3-6条): 标题含漏斗/转化/金字塔，类别|数值',
  '· 对比(2条): 标题含对比/VS，对象：说明',
  '· 多维网格(4-5条): 短标签：说明（标签≤10字）',
  '· 金句(1条): 完整判断句25-60字，summary写支撑事实'
].join('\n');

const COMPACT_COPY_RULES = '标题为结论句(≤30字，忌空泛)；summary为一句话核心判断(18-42字，不与标题重复)；content为3-5条完整短句(14-36字，含事实/依据/做法)；notes为口语演讲备注(40-90字)。';

// How much text a page may carry. Without this the model has no notion of
// density: a ten page deck and a three page deck get the same wall of text,
// and the user cannot ask for a terse or a thorough version.
const DENSITY_RULES = {
  concise: {
    label: '精简',
    rule: '每页 2-3 条要点、每条 ≤20 字、整页正文合计 ≤120 字；只留最关键的结论与一个支撑事实，不展开机制'
  },
  standard: {
    label: '标准',
    rule: '每页 3-5 条要点、每条 14-36 字、整页正文合计 ≤200 字；结论先行，每条带一个依据或做法'
  },
  'text-heavy': {
    label: '详实',
    rule: '每页 4-6 条要点、每条 20-48 字、整页正文合计 ≤320 字；在结论之外补齐机制、边界条件与落地步骤'
  }
};

const DEFAULT_DENSITY = 'standard';

function describeDensity(density) {
  const rule = DENSITY_RULES[density] || DENSITY_RULES[DEFAULT_DENSITY];
  return `内容密度（${rule.label}）：${rule.rule}。`;
}

function compactMotifList() {
  // The guide carries the semantic meaning of every motif, so the model picks
  // a motif that fits the page instead of copying a fixed value from an
  // example (which used to make every deck look the same).
  return `visual 从下列母题中选 1 个，必须与本页内容语义匹配：\n${describeMotifGuides()}`;
}

function compactDiagramList() {
  return `当页面表达循环、生态、象限、交集、组织拆解、阶段演进、金字塔或支柱关系时，可附带可选字段 "diagram":{"kind":"类型","nodes":[{"title":"短标题","body":"简述"}]}，类型可选：\n${describeDiagramKinds()}\n\n${describeInfographicTemplates()}`;
}

function buildChapterRule(pages) {
  const totalPages = Number(pages);
  if (!Number.isFinite(totalPages) || totalPages < 5) {
    return '页数少于 5 页时不强制单独章节页，仍需按逻辑层次组织。';
  }
  const bodyPages = totalPages - 4;
  const minChapters = Math.max(1, Math.round(Math.max(bodyPages, 1) / 4));
  return `共${totalPages}页，正文约 ${Math.max(bodyPages, 1)} 页，可按需设置约 ${minChapters} 个章节页（5 页示例：1封面、2核心开篇/第一部分、3主体展开、4总结与行动、5结束页；若不需要目录或独立章节页，可直接以内容页推进）。`;
}

module.exports = {
  CORE_THEORY_SKILL,
  COMPACT_LAYOUT_SKILL,
  COMPACT_COPY_RULES,
  DENSITY_RULES,
  DEFAULT_DENSITY,
  describeDensity,
  compactMotifList,
  compactDiagramList,
  buildChapterRule,
  describeStructureSkill
};
