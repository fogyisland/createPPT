// The infographic catalogue must stay honest: every template the model is
// told about has to render against the installed @antv/infographic.
//
// The full sweep over all 143 renderable templates is opt-in
// (RUN_FULL_INFOGRAPHIC_SWEEP=1) because it renders a couple of hundred
// SVGs; the default run checks one template per family and per data schema.
import { describe, it, expect } from 'vitest';
import { renderToString } from '@antv/infographic/ssr';
import {
  INFOGRAPHIC_FAMILIES,
  describeInfographicTemplates,
  listTemplateIds,
  familyOf,
  dataKeyOf,
  needsNestedItems
} from '../src/main/infographic-catalog.js';

const THEME = [
  'theme',
  '  colorBg #FFFFFF',
  '  colorPrimary #0288D1',
  '  palette #0288D1 #73DAE7 #01579B',
  '  base',
  '    text',
  '      font-family Microsoft YaHei'
].join('\n');

const ITEMS = [
  { label: '第一步', desc: '说明文字', time: '2024', value: 42 },
  { label: '第二步', desc: '说明文字', time: '2025', value: 58 },
  { label: '第三步', desc: '说明文字', time: '2026', value: 77 }
];

// Returns the data block plus a marker string that must appear in the SVG.
function itemsBlock(dataKey, nested) {
  if (nested) {
    return {
      marker: '甲一',
      block: [
        '    - label 甲',
        '      desc 说明',
        '      children',
        '        - label 甲一',
        '          desc 说明',
        '        - label 甲二',
        '          desc 说明',
        '    - label 乙',
        '      desc 说明',
        '      children',
        '        - label 乙一',
        '          desc 说明'
      ].join('\n')
    };
  }
  if (dataKey === 'sequences') {
    return {
      marker: '第一步',
      block: ITEMS.map((it) => `    - time ${it.time}\n      label ${it.label}\n      desc ${it.desc}`).join('\n')
    };
  }
  if (dataKey === 'values') {
    return {
      marker: '第一步',
      block: ITEMS.map((it) => `    - label ${it.label}\n      value ${it.value}\n      desc ${it.desc}`).join('\n')
    };
  }
  return {
    marker: '第一步',
    block: ITEMS.map((it) => `    - label ${it.label}\n      desc ${it.desc}`).join('\n')
  };
}

function dslFor(templateId) {
  const dataKey = dataKeyOf(templateId);
  const { block } = itemsBlock(dataKey, needsNestedItems(templateId));
  return `infographic ${templateId}\ndata\n  title 标题\n  desc 描述\n  ${dataKey}\n${block}\n${THEME}`;
}

// The text lives in foreignObject spans, not in SVG <text> elements.
function hasRenderedText(svg) {
  return /<span|<text|<tspan/i.test(svg);
}

describe('infographic catalogue', () => {
  it('describes every family with its data key', () => {
    const text = describeInfographicTemplates();
    for (const family of INFOGRAPHIC_FAMILIES) {
      expect(text).toContain(family.dataKey);
      expect(text).toContain(family.intent);
    }
    expect(text.length).toBeLessThan(1400);
  });

  it('maps every advertised template to a family and a data key', () => {
    for (const id of listTemplateIds()) {
      expect(familyOf(id), id).not.toBeNull();
      expect(dataKeyOf(id), id).toBeTruthy();
    }
  });

  it('renders one template of every family and every data schema', async () => {
    const seen = new Set();
    const picks = [];
    for (const family of INFOGRAPHIC_FAMILIES) {
      const flat = family.templates.find((t) => !needsNestedItems(t.id));
      const nested = family.templates.find((t) => needsNestedItems(t.id));
      if (flat) picks.push(flat.id);
      if (nested) picks.push(nested.id);
      seen.add(`${family.key}:flat`);
      if (nested) seen.add(`${family.key}:nested`);
    }
    expect(seen.size).toBeGreaterThanOrEqual(4);

    for (const id of picks) {
      const svg = await renderToString(dslFor(id));
      expect(svg.length, id).toBeGreaterThan(200);
      expect(hasRenderedText(svg), id).toBe(true);
      expect(svg, id).toContain(itemsBlock(dataKeyOf(id), needsNestedItems(id)).marker);
    }
  });

  it('renders every advertised template', async () => {
    for (const id of listTemplateIds()) {
      const svg = await renderToString(dslFor(id));
      expect(svg.length, id).toBeGreaterThan(200);
      expect(hasRenderedText(svg), id).toBe(true);
      expect(svg, id).toContain(itemsBlock(dataKeyOf(id), needsNestedItems(id)).marker);
    }
  });

  it.skipIf(!process.env.RUN_FULL_INFOGRAPHIC_SWEEP)('sweeps every renderable template of the installed package', async () => {
    const antv = require('@antv/infographic');
    const byFamily = {};
    for (const id of antv.getTemplates()) {
      const family = id.split('-')[0];
      (byFamily[family] = byFamily[family] || []).push(id);
    }
    // The hierarchy and relation families are broken in this package version:
    // hierarchy throws "mindmap is not a function", relation never finishes
    // its layout. They are deliberately not advertised.
    for (const family of Object.keys(byFamily)) {
      if (family === 'hierarchy' || family === 'relation') continue;
      const dataKey = { list: 'lists', sequence: 'sequences', chart: 'values', compare: 'compares', quadrant: 'compares' }[family];
      if (!dataKey) continue;
      for (const id of byFamily[family]) {
        const dsl = `infographic ${id}\ndata\n  title 标题\n  desc 描述\n  ${dataKey}\n${itemsBlock(dataKey, false)}\n${THEME}`;
        const svg = await Promise.race([
          renderToString(dsl),
          new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 8000))
        ]);
        expect(svg.length, id).toBeGreaterThan(200);
      }
    }
  });
});
