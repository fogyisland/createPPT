import { describe, it, expect } from 'vitest';
import {
  LANGUAGES,
  normalizeLanguage,
  detectLanguage,
  resolveLanguage,
  getDeckLabels,
  formatLabel,
  themeLabels,
  describeLanguage
} from '../src/main/deck-labels.js';
import { buildOutlinePrompt, buildRevisePrompt, buildRepairPrompt } from '../src/main/ai-service.js';

describe('deck labels', () => {
  it('normalises language codes and rejects unknown values', () => {
    expect(normalizeLanguage('zh-CN')).toBe('zh');
    expect(normalizeLanguage('ZH')).toBe('zh');
    expect(normalizeLanguage('en-US')).toBe('en');
    expect(normalizeLanguage('english')).toBe('en');
    expect(normalizeLanguage('auto')).toBe('auto');
    expect(normalizeLanguage('')).toBe('auto');
    expect(normalizeLanguage('fr')).toBe('auto');
    expect(LANGUAGES.map((item) => item.id)).toEqual(['auto', 'zh', 'en']);
  });

  it('detects Chinese from CJK characters', () => {
    expect(detectLanguage('人工智能教育')).toBe('zh');
    expect(detectLanguage('AI in Education')).toBe('en');
    expect(detectLanguage('')).toBe('en');
  });

  it('resolves explicit choices first and falls back to content detection', () => {
    expect(resolveLanguage('en', '中文主题')).toBe('en');
    expect(resolveLanguage('zh', 'English topic')).toBe('zh');
    expect(resolveLanguage('auto', '中文主题')).toBe('zh');
    expect(resolveLanguage('auto', 'English topic')).toBe('en');
  });

  it('returns complete label sets per language', () => {
    const zh = getDeckLabels('zh', '主题');
    const en = getDeckLabels('en', '主题');
    expect(zh.code).toBe('zh');
    expect(en.code).toBe('en');
    expect(zh.tocTitle).toBe('目录');
    expect(en.tocTitle).toBe('Contents');
    expect(zh.summaryLabel).toBe('内容主旨');
    expect(en.summaryLabel).toBe('Key message');
    expect(zh.closingTitle).toBe('Thanks');
    expect(en.closingTitle).toBe('Thanks');
    expect(Object.keys(zh).sort()).toEqual(Object.keys(en).sort());
  });

  it('formats template labels and falls back safely', () => {
    expect(formatLabel('第 {n} 部分', { n: 2 })).toBe('第 2 部分');
    expect(formatLabel('{label} · 最高', { label: '华东' })).toBe('华东 · 最高');
    expect(formatLabel('极差 {range}', {})).toBe('极差 ');
    expect(formatLabel('')).toBe('');
  });

  it('reads labels from the theme and falls back to Chinese', () => {
    const custom = { labels: { summaryLabel: 'Key message' } };
    expect(themeLabels(custom).summaryLabel).toBe('Key message');
    expect(themeLabels({}).summaryLabel).toBe('内容主旨');
    expect(themeLabels(null).tocTitle).toBe('目录');
  });

  it('describes language instructions for prompts', () => {
    expect(describeLanguage('en', '中文主题').promptLine).toContain('英文');
    expect(describeLanguage('zh', 'English').promptLine).toContain('简体中文');
    expect(describeLanguage('auto', 'AI Growth').code).toBe('en');
  });
});

describe('prompt language and layout conventions', () => {
  it('injects the selected language into outline / repair / revise prompts', () => {
    const outline = buildOutlinePrompt('AI 教育', 8, 'auto', null, 'en');
    expect(outline).toContain('全文使用英文');
    expect(buildOutlinePrompt('AI 教育', 8).includes('全文使用简体中文')).toBe(true);

    const repair = buildRepairPrompt('AI 教育', [], ['第 3 页缺少内容主旨'], 'auto', 'en');
    expect(repair).toContain('全文使用英文');

    const revise = buildRevisePrompt('AI 教育', { title: '旧标题' }, 3, '更精炼', 'auto', 'en');
    expect(revise).toContain('全文使用英文');
  });

  it('documents line / pie / table writing conventions', () => {
    const prompt = buildOutlinePrompt('AI 教育', 8);
    expect(prompt).toContain('折线图');
    expect(prompt).toContain('饼图');
    expect(prompt).toContain('表格页');
    expect(prompt).toContain('第一行为表头');
    expect(buildRepairPrompt('AI 教育', [], ['问题'], 'auto')).toContain('表格行');
    expect(buildRevisePrompt('AI 教育', { title: '标题' }, 3, '改', 'auto')).toContain('表格行');
  });
});
