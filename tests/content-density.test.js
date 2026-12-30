// The content density knob: how much copy a page may carry. It reaches the
// model through the outline prompt and is checked again by the QA audit, so
// both sides have to agree on the budget.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildOutlinePrompt, buildRepairPrompt, buildRevisePrompt } from '../src/main/ai-service.js';
import { describeDensity, DENSITY_RULES, DEFAULT_DENSITY } from '../src/main/ppt-skill.js';
import { auditOutline, pageTextLimit, PAGE_TEXT_LIMITS } from '../src/main/slide-qa.js';
import { validateSetting, defaultSettings } from '../src/main/settings-store.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'src');

const DENSITIES = ['concise', 'standard', 'text-heavy'];

describe('content density', () => {
  it('has a rule for every density and a default', () => {
    expect(DEFAULT_DENSITY).toBe('standard');
    for (const density of DENSITIES) {
      expect(DENSITY_RULES[density], density).toBeTruthy();
      expect(describeDensity(density)).toContain(density === 'standard' ? '标准' : DENSITY_RULES[density].label);
    }
  });

  it('falls back to the standard rule for an unknown density', () => {
    expect(describeDensity('nonsense')).toBe(describeDensity('standard'));
  });

  it('puts the density rule into the outline prompt', () => {
    for (const density of DENSITIES) {
      const prompt = buildOutlinePrompt('主题', 10, 'auto', null, 'auto', density);
      expect(prompt, density).toContain(DENSITY_RULES[density].rule);
    }
  });

  it('gives a different budget to each density', () => {
    const budgets = DENSITIES.map((density) => {
      const prompt = buildOutlinePrompt('主题', 10, 'auto', null, 'auto', density);
      const match = prompt.match(/整页正文合计 ≤(\d+) 字/);
      expect(match, density).toBeTruthy();
      return Number(match[1]);
    });
    expect(budgets).toEqual([...budgets].sort((a, b) => a - b));
    expect(budgets[0]).toBeLessThan(budgets[2]);
  });

  it('uses the standard budget when no density is given', () => {
    const prompt = buildOutlinePrompt('主题', 10, 'auto', null, 'auto');
    expect(prompt).toContain(DENSITY_RULES.standard.rule);
  });

  it('puts the density rule into the repair and revision prompts', () => {
    const repair = buildRepairPrompt('主题', [{ page: 1 }], ['第 1 页正文过长'], 'auto', 'auto', 'concise');
    expect(repair).toContain(DENSITY_RULES.concise.rule);
    const revise = buildRevisePrompt('主题', { title: 't' }, 1, '精简一点', 'auto', 'auto', 'concise');
    expect(revise).toContain(DENSITY_RULES.concise.rule);
  });

  it('flags a page that overruns the density budget', () => {
    // The audit only inspects content pages, and those start at index 2.
    const outline = [
      { page: 1, title: '封面', summary: '副标题', content: [] },
      { page: 2, title: '目录', summary: '', content: [] },
      {
        page: 3,
        title: '结论',
        summary: '一句话判断',
        content: ['要点'.repeat(30), '另一条'.repeat(30)]
      }
    ];
    const concise = auditOutline(outline, { density: 'concise' });
    const textHeavy = auditOutline(outline, { density: 'text-heavy' });
    expect(concise.some((w) => w.includes('正文过长'))).toBe(true);
    expect(textHeavy.some((w) => w.includes('正文过长'))).toBe(false);
  });

  it('keeps the QA budget in step with the prompt budget', () => {
    for (const density of DENSITIES) {
      const match = describeDensity(density).match(/整页正文合计 ≤(\d+) 字/);
      expect(Number(match[1]), density).toBe(pageTextLimit(density));
    }
    expect(PAGE_TEXT_LIMITS.standard).toBe(pageTextLimit('unknown-density'));
  });

  it('accepts only the known densities as a setting', () => {
    expect(validateSetting('contentDensity', 'concise')).toBe('concise');
    expect(validateSetting('contentDensity', 'text-heavy')).toBe('text-heavy');
    expect(validateSetting('contentDensity', 'verbose')).toBeUndefined();
    expect(defaultSettings.contentDensity).toBe('standard');
  });

  it('offers the densities in the create panel', () => {
    const html = fs.readFileSync(path.join(srcDir, 'index.html'), 'utf8');
    const match = html.match(/<select id="densitySelect"[\s\S]*?<\/select>/);
    expect(match).not.toBeNull();
    const options = Array.from(match[0].matchAll(/<option value="([^"]+)"/g)).map((m) => m[1]);
    expect(options).toEqual(DENSITIES);
  });
});
