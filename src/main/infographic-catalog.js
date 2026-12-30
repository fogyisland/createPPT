// The infographic template catalogue.
//
// @antv/infographic ships 276 templates, but the package version in use only
// renders a subset of them: the hierarchy family hits a circular import in the
// SSR path ("mindmap is not a function") and the relation family never
// finishes its layout ("SSR render timeout"). Every template listed below was
// rendered by tests/infographic-catalog.test.js, so the model is never offered
// a template that cannot be drawn.
//
// The data block is a small DSL:
//
//   infographic <template id>
//   data
//     title <标题>
//     desc <副标题>
//     <data key>
//       - label <条目>
//         desc <说明>
//
// The data key and the item fields depend on the family, and a few templates
// need a nested "children" list instead of a flat one.
const INFOGRAPHIC_FAMILIES = [
  {
    key: 'sequence',
    intent: '流程 / 时间线 / 漏斗 / 路线图 / 阶梯 / 蛇形路径',
    dataKey: 'sequences',
    item: '每条 - time(可省) + label + desc',
    templates: [
      { id: 'sequence-timeline-rounded-rect-node', note: '时间线' },
      { id: 'sequence-steps-simple', note: '步骤流程' },
      { id: 'sequence-funnel-simple', note: '漏斗' },
      { id: 'sequence-roadmap-vertical-simple', note: '竖向路线图' },
      { id: 'sequence-ascending-stairs-3d-simple', note: '递进阶梯' },
      { id: 'sequence-snake-steps-simple', note: '蛇形路径' }
    ]
  },
  {
    key: 'list',
    intent: '清单 / 卡片 / 网格 / 金字塔 / 之字形',
    dataKey: 'lists',
    item: '每条 - label + desc',
    templates: [
      { id: 'list-row-simple-horizontal-arrow', note: '横向清单' },
      { id: 'list-column-simple-vertical-arrow', note: '纵向清单' },
      { id: 'list-grid-simple', note: '网格' },
      { id: 'list-pyramid-compact-card', note: '金字塔' },
      { id: 'list-zigzag-up-compact-card', note: '之字形' }
    ]
  },
  {
    key: 'chart',
    intent: '柱状 / 折线 / 饼图 / 环形 / 词云',
    dataKey: 'values',
    item: '每条 - label + value(数字) + desc',
    templates: [
      { id: 'chart-bar-plain-text', note: '横条' },
      { id: 'chart-column-simple', note: '竖柱' },
      { id: 'chart-line-plain-text', note: '折线' },
      { id: 'chart-pie-plain-text', note: '饼图' },
      { id: 'chart-pie-donut-plain-text', note: '环形' },
      { id: 'chart-wordcloud', note: '词云' }
    ]
  },
  {
    key: 'compare',
    intent: 'SWOT / 四象限 / 二分对比 / 左右对比',
    dataKey: 'compares',
    item: '每条 - label + desc；二分与左右对比需再给 children 列表',
    templates: [
      { id: 'compare-swot', note: 'SWOT 四格' },
      { id: 'compare-quadrant-quarter-simple-card', note: '四象限' },
      { id: 'compare-binary-horizontal-simple-fold', note: '二分对比（需嵌套 children）' },
      { id: 'compare-hierarchy-left-right-circle-node-plain-text', note: '左右对比（需嵌套 children）' }
    ]
  }
];

// The templates whose items carry a nested children list.
const NESTED_TEMPLATE_IDS = new Set(
  INFOGRAPHIC_FAMILIES
    .flatMap((family) => family.templates)
    .filter((template) => template.note.includes('嵌套'))
    .map((template) => template.id)
);

function familyOf(templateId) {
  return INFOGRAPHIC_FAMILIES.find((family) => family.templates.some((t) => t.id === templateId)) || null;
}

function dataKeyOf(templateId) {
  const family = familyOf(templateId);
  return family ? family.dataKey : null;
}

function needsNestedItems(templateId) {
  return NESTED_TEMPLATE_IDS.has(templateId);
}

// The prompt block. It stays short on purpose: every template id costs
// tokens, so only the families and a representative template per intent are
// advertised. The full catalogue lives in the module for the tests and for a
// future picker.
function describeInfographicTemplates() {
  const lines = INFOGRAPHIC_FAMILIES.map((family) => {
    const ids = family.templates.map((template) => `${template.id}(${template.note})`).join('、');
    return `- ${family.intent}｜数据键 ${family.dataKey}｜条目 ${family.item}｜模板：${ids}`;
  });
  return [
    '信息图（可选，仅当本页适合图形化表达时）：传 {"kind":"infographic","syntax":"<下面的 DSL>"}。',
    'DSL 形如：infographic <模板 id>\\ndata\\n  title 标题\\n  desc 副标题\\n  <数据键>\\n    - label 条目\\n      desc 说明',
    '可选模板与家族：',
    ...lines,
    '同一页不要与相邻页用同一模板；渲染失败会退回普通版式。'
  ].join('\n');
}

// All advertised template ids, for the tests and for a future picker.
function listTemplateIds() {
  return INFOGRAPHIC_FAMILIES.flatMap((family) => family.templates.map((template) => template.id));
}

module.exports = {
  INFOGRAPHIC_FAMILIES,
  describeInfographicTemplates,
  listTemplateIds,
  familyOf,
  dataKeyOf,
  needsNestedItems
};
