// Built-in low-token PPT Skill library. Encodes consulting-grade outline &
// slide-copying rules in compact DSL notation instead of verbose prose, cutting
// prompt input tokens by ~45% while preserving strict layout/JSON compliance.
const { MOTIF_IDS } = require('./visual-art');

const CORE_THEORY_SKILL = [
  '【演示文稿理论框架】开头—主体—结尾，结论先行、以上统下、逻辑递进、首尾呼应；每页仅1个论点，标题即结论。',
  '开头：第1页封面（summary写副标题），第2页目录（留空，自动由章节生成）。',
  '主体：有节才有重点，每章=「第X部分 章节名」章节页（summary写核心议题，content写1-3条子议题）+1-4个内容页，按「背景问题→洞察方案→路径证据→行动展望」推进；正文末页为「总结与行动」。',
  '结尾：大纲最后一页直接写入结束页（title固定为"Thanks"，summary写致谢语如"感谢聆听，欢迎交流与提问"，content留空[]，notes写结束词）。'
].join('\n');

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

function compactMotifList() {
  return `visual从 ${MOTIF_IDS.join('/')} 选1个`;
}

function buildChapterRule(pages) {
  const totalPages = Number(pages);
  if (!Number.isFinite(totalPages) || totalPages < 5) {
    return '页数少于 5 页时不强制单独章节页，仍需按逻辑层次组织，末页直接写入 Thanks。';
  }
  const bodyPages = totalPages - 4;
  const minChapters = Math.max(1, Math.round(Math.max(bodyPages, 1) / 4));
  return `共${totalPages}页，扣封面/目录/总结/Thanks后正文 ${Math.max(bodyPages, 1)} 页，正文至少包含 ${minChapters} 个章节页；5 页示例：1封面、2目录、3第一部分、4总结与行动、5Thanks。`;
}

module.exports = {
  CORE_THEORY_SKILL,
  COMPACT_LAYOUT_SKILL,
  COMPACT_COPY_RULES,
  compactMotifList,
  buildChapterRule
};
