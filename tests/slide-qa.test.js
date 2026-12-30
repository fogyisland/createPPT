import { describe, it, expect } from 'vitest';
import { auditOutline } from '../src/main/slide-qa.js';

const cleanOutline = [
  { title: '封面', summary: '一句话副标题', content: [], notes: '开场白' },
  { title: '目录', summary: '', content: [] },
  { title: '第一部分 建设背景', summary: '本章回答为什么要现在启动建设', content: ['本章核心议题'] },
  {
    title: '智能备课成为教学新常态',
    summary: '智能备课已从试点工具变成日常教学的基础设施',
    content: ['教师每周使用频次明显提升', '备课资源从个人积累转向全校共享', '课堂反馈速度显著加快']
  },
  {
    title: '三阶段落地路径',
    summary: '落地需要分试点、推广、运营三步走',
    content: [
      '第一阶段 试点：选取 2–3 个学科跑通流程',
      '第二阶段 推广：覆盖全体教师并沉淀模板',
      '第三阶段 运营：建立月度复盘机制'
    ]
  },
  {
    title: '价值总结',
    summary: '效率提升最终体现在成绩与负担的双重改善',
    content: ['85%|学生成绩提升', '3.5倍|备课效率提升']
  }
];

describe('outline QA audit', () => {
  it('passes a well-formed deck with no warnings', () => {
    expect(auditOutline(cleanOutline)).toEqual([]);
  });

  it('does not complain about empty cover or table-of-contents pages', () => {
    expect(auditOutline([
      { title: '封面', content: [] },
      { title: '目录', content: [] }
    ])).toEqual([]);
  });

  it('flags content pages without a key message or with too few points', () => {
    const warnings = auditOutline([
      { title: '封面', content: [] },
      { title: '目录', content: [] },
      { title: '只有标题的页面', content: [] },
      { title: '只有一条短语的页面', summary: '这一页只写了一条很短的短语', content: ['作用有限'] }
    ]);
    expect(warnings.some((w) => w.includes('第 3 页缺少内容主旨'))).toBe(true);
    expect(warnings.some((w) => w.includes('第 3 页没有正文内容'))).toBe(true);
    expect(warnings.some((w) => w.includes('第 4 页要点过少'))).toBe(true);
  });

  it('flags a key message that repeats or bloats the title', () => {
    const warnings = auditOutline([
      { title: '封面', content: [] },
      { title: '目录', content: [] },
      {
        title: '智能备课成为教学新常态',
        summary: '智能备课成为教学新常态',
        content: ['第一条要点内容', '第二条要点内容']
      },
      {
        title: '长主旨测试',
        summary: '这是一段明显过长的内容主旨文本，用来验证质量检查能否发现主旨过长的问题并提醒作者精简压缩到合理长度以内',
        content: ['第一条要点内容', '第二条要点内容']
      }
    ]);
    expect(warnings.some((w) => w.includes('第 3 页内容主旨与标题重复'))).toBe(true);
    expect(warnings.some((w) => w.includes('第 4 页内容主旨过长'))).toBe(true);
  });

  it('reports an empty or malformed outline', () => {
    expect(auditOutline([])).toEqual(['大纲内容为空，无法生成 PPT']);
    expect(auditOutline(null)).toEqual(['大纲内容为空，无法生成 PPT']);
    expect(auditOutline([null])).toContain('第 1 页数据格式异常');
  });

  it('flags placeholder copy in titles and bullet items', () => {
    const warnings = auditOutline([
      { title: '封面', content: ['副标题'] },
      { title: '目录', content: [] },
      { title: 'TODO 待补充的标题', content: ['Lorem ipsum dolor sit amet'] }
    ]);
    expect(warnings.some((w) => w.includes('第 3 页标题包含占位文本'))).toBe(true);
    expect(warnings.some((w) => w.includes('第 3 页第 1 条包含占位文本'))).toBe(true);
  });

  it('flags overlong titles', () => {
    const longTitle = '这是一个明显超过三十四个字长度的页面标题，用来验证质量检查能够发现标题过长的问题并提醒精简';
    const warnings = auditOutline([
      { title: '封面', content: ['副标题'] },
      { title: '目录', content: [] },
      { title: longTitle, content: ['要点一', '要点二'] }
    ]);
    expect(warnings.some((w) => w.includes('标题过长'))).toBe(true);
  });

  it('flags too many bullets and empty content pages', () => {
    const warnings = auditOutline([
      { title: '封面', content: ['副标题'] },
      { title: '目录', content: [] },
      { title: '要点太多的页面', content: ['一', '二', '三', '四', '五', '六', '七'] },
      { title: '空白内容页', content: [] }
    ]);
    expect(warnings.some((w) => w.includes('第 3 页要点过多（7 条）'))).toBe(true);
    expect(warnings.some((w) => w.includes('第 4 页没有正文内容'))).toBe(true);
  });

  it('allows a longer solo statement but flags long bullets in lists', () => {
    const solo = '这是一句用于阅读页的完整论断，长度约五十字左右，单独展示时版式允许它占据更大的字号与空间，不会造成截断。';
    const soloWarnings = auditOutline([
      { title: '封面', content: ['副标题'] },
      { title: '目录', content: [] },
      { title: '核心判断', summary: '单独展示的完整论断需要更大字号与留白', content: [solo] }
    ]);
    expect(soloWarnings).toEqual([]);
    const listWarnings = auditOutline([
      { title: '封面', content: ['副标题'] },
      { title: '目录', content: [] },
      { title: '多条列表', content: [solo, '另一条较短的要点'] }
    ]);
    expect(listWarnings.some((w) => w.includes('第 3 页第 1 条过长'))).toBe(true);
  });

  it('warns when two adjacent content pages share the same layout', () => {
    const warnings = auditOutline([
      { title: '封面', content: [] },
      { title: '目录', content: [] },
      {
        title: '课堂变化',
        summary: '授课方式从单向讲授转向人机协同',
        content: ['教师角色转向学习设计', '课堂节奏更贴近个体差异', '评价方式更加过程化']
      },
      {
        title: '教研变化',
        summary: '教研协作从个人经验沉淀为组织资产',
        content: ['备课资源在校内持续共享', '听评课记录自动归纳结论', '教研迭代速度明显加快']
      }
    ]);
    expect(warnings.some((w) => w.includes('第 4 页与上一页版式相同'))).toBe(true);
  });

  it('does not warn about consecutive chapter dividers', () => {
    expect(auditOutline([
      { title: '封面', content: ['副标题'] },
      { title: '目录', content: [] },
      { title: '第一部分 背景', summary: '为什么是现在', content: [] },
      { title: '第二部分 方案', summary: '具体怎么做', content: [] }
    ])).toEqual([]);
  });

  it('does not flag a chapter divider with a single item', () => {
    expect(auditOutline([
      { title: '封面', content: ['副标题'] },
      { title: '目录', content: [] },
      { title: '第二部分 技术架构', summary: '本章说明从数据到决策的完整链路', content: ['从数据到决策的完整链路'] }
    ])).toEqual([]);
  });

  it('audits page 2 when it is a content slide and flags duplicate titles or repeated visuals', () => {
    const warnings = auditOutline([
      { title: '封面', content: ['副标题'] },
      { title: '执行摘要', summary: '', content: ['要点一说明', '要点二说明'], visual: 'growth' },
      { title: '执行摘要', summary: '核心判断说明', content: ['85%|效率提升', '20%|成本下降'], visual: 'growth' },
      { title: '数据明细', summary: '表格列数超限检查', content: ['A|B|C|D|E|F', '1|2|3|4|5|6'] }
    ]);
    expect(warnings.some((w) => w.includes('第 2 页缺少内容主旨'))).toBe(true);
    expect(warnings.some((w) => w.includes('第 3 页标题与前面页面重复'))).toBe(true);
    expect(warnings.some((w) => w.includes('第 3 页与上一页视觉母题相同'))).toBe(true);
    expect(warnings.some((w) => w.includes('第 4 页表格列数过多'))).toBe(true);
  });
});
