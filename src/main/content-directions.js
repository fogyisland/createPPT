// Content directions ("使用场景") that steer how the generated outline is written:
// who the audience is, what the deck should achieve, the tone, the narrative
// structure, the preferred evidence and the pitfalls to avoid.
const DEFAULT_DIRECTION_ID = 'auto';

const DIRECTIONS = [
  {
    id: 'auto',
    label: '自动判断',
    hint: '按主题自动匹配受众、语气与叙事结构',
    audience: '根据主题推断最可能的目标受众',
    goal: '结合主题选择最合适的场景（经营汇报、工作复盘、教学培训、商业路演、产品发布、学术答辩、项目立项、品牌宣讲等）',
    tone: '与该场景匹配的语气',
    structure: '按所选场景的通行叙事结构组织，同时遵循下面的理论框架',
    evidence: '与主题相关的公开事实、行业常识与可验证数据；没有可靠数据时不要编造精确数字',
    avoid: '避免与场景不符的语气与套话，避免空泛口号'
  },
  {
    id: 'executive',
    label: '经营决策汇报',
    hint: '面向决策层：结论先行、数据支撑、落到决策请求',
    audience: '公司决策层、高管与董事会',
    goal: '用最短时间讲清判断、依据与需要拍板的事项',
    tone: '结论先行、精炼果断、对结果负责',
    structure: '核心判断 → 关键依据（数据、对比、案例）→ 方案与取舍 → 资源与风险 → 决策请求与下一步',
    evidence: '经营指标、财务与效率数据、行业标杆对比、关键里程碑',
    avoid: '过程流水账、技术细节堆砌、只报喜不报忧'
  },
  {
    id: 'review',
    label: '工作复盘 / 述职',
    hint: '面向上级与团队：目标—结果—归因—改进',
    audience: '直属上级、团队与协作方',
    goal: '讲清目标完成情况、得失归因与下阶段改进举措',
    tone: '坦诚务实、数据说话、聚焦改进',
    structure: '目标与背景 → 结果达成 → 亮点与不足 → 原因分析 → 经验沉淀 → 下阶段举措',
    evidence: '目标完成率、关键里程碑、典型案例、问题清单与改进项',
    avoid: '只罗列做了什么、把客观原因当挡箭牌、下阶段计划空泛'
  },
  {
    id: 'training',
    label: '教学培训',
    hint: '面向学员：由浅入深、步骤示范、案例 + 练习',
    audience: '学员、教师或新员工',
    goal: '让听众听懂、记住并照着做',
    tone: '由浅入深、亲切清晰、多举例多示范',
    structure: '为什么学（痛点与收益）→ 核心概念 → 步骤演示 → 案例与易错点 → 练习与小结',
    evidence: '生活化案例、示范步骤、操作清单、常见误区',
    avoid: '概念堆砌、一次灌输过多抽象术语、缺少可照着做的步骤'
  },
  {
    id: 'pitch',
    label: '商业路演',
    hint: '面向投资人或合作方：痛点—方案—市场—进展—诉求',
    audience: '投资人、潜在客户或合作伙伴',
    goal: '在有限时间内建立信任与兴趣，推动下一步约谈或合作',
    tone: '有张力、故事化、以价值与增长为核心',
    structure: '痛点与机会 → 解决方案 → 产品与商业模式 → 市场与竞争 → 进展与团队 → 融资或合作诉求',
    evidence: '市场空间、关键指标与增长、客户验证、里程碑与团队履历',
    avoid: '只讲情怀不讲商业逻辑、堆砌参数、没有明确的诉求'
  },
  {
    id: 'launch',
    label: '产品发布',
    hint: '面向用户与媒体：痛点—亮相—亮点—场景—行动',
    audience: '客户、用户与媒体',
    goal: '让用户记住一个核心卖点，并知道现在就能做什么',
    tone: '有画面感、强调体验与差异化、少术语多场景',
    structure: '用户痛点 → 产品亮相 → 核心亮点（每页一个）→ 场景演示 → 价格与行动号召',
    evidence: '使用场景演示、前后对比、用户证言、真实数据',
    avoid: '参数说明书式罗列、内部术语、没有行动号召'
  },
  {
    id: 'academic',
    label: '学术答辩 / 课题汇报',
    hint: '面向评审专家：背景—方法—结果—讨论—结论',
    audience: '评审专家、答辩委员会或同行研究者',
    goal: '证明研究问题有价值、方法可靠、结论站得住',
    tone: '严谨客观、可验证、克制',
    structure: '研究背景与问题 → 文献缺口 → 方法与数据 → 结果与验证 → 讨论 → 结论与展望',
    evidence: '实验数据、对照与显著性、图表、可复现的流程、文献依据',
    avoid: '夸大结论、缺少对照、把相关性说成因果'
  },
  {
    id: 'proposal',
    label: '项目立项 / 方案汇报',
    hint: '面向评审或甲方：必要性—方案—进度—预算—风险',
    audience: '评审组、管理层或甲方客户',
    goal: '论证项目必要、可行、可控，并争取批准或签约',
    tone: '论证充分、边界清晰、有成本与风险意识',
    structure: '背景与必要性 → 目标与范围 → 方案与技术路线 → 进度与里程碑 → 预算与资源 → 风险与对策 → 预期收益',
    evidence: '可行性分析、里程碑计划、预算测算、风险清单、同类案例',
    avoid: '只讲愿景不讲边界、遗漏预算与风险、目标不可衡量'
  },
  {
    id: 'marketing',
    label: '品牌宣讲 / 招商推介',
    hint: '面向客户与渠道：机会—价值—差异化—案例—合作',
    audience: '客户、渠道商或公众',
    goal: '建立品牌认知与信任，促成合作或购买',
    tone: '有感染力、场景化、突出价值主张',
    structure: '趋势与机会 → 品牌或产品价值 → 差异化优势 → 案例与见证 → 合作路径或行动号召',
    evidence: '用户案例、口碑证言、市场数据、合作政策',
    avoid: '自说自话的夸赞、没有案例、政策与权益讲不清'
  }
];

function getDirection(id) {
  const key = String(id || '').trim();
  return DIRECTIONS.find((direction) => direction.id === key) || DIRECTIONS[0];
}

function describeDirection(id) {
  const direction = getDirection(id);
  const autoNote = direction.id === DEFAULT_DIRECTION_ID
    ? '（先根据主题判断最合适的场景，再按该场景的受众、语气与叙事习惯撰写）'
    : '';
  return [
    '【内容方向】',
    `方向：${direction.label}${autoNote}`,
    `目标受众：${direction.audience}`,
    `核心目的：${direction.goal}`,
    `语气风格：${direction.tone}`,
    `叙事结构：${direction.structure}`,
    `证据偏好：${direction.evidence}`,
    `需要避免：${direction.avoid}`
  ].join('\n');
}

function directionLine(id) {
  const direction = getDirection(id);
  if (direction.id === DEFAULT_DIRECTION_ID) return '内容方向：自动判断（保持原页面的场景与语气）';
  return `内容方向：${direction.label}（受众：${direction.audience}；语气：${direction.tone}）`;
}

module.exports = {
  DEFAULT_DIRECTION_ID,
  DIRECTIONS,
  getDirection,
  describeDirection,
  directionLine
};
