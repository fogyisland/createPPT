import { describe, it, expect } from 'vitest';
import {
  MAX_PAGES,
  sanitizeText,
  normalizeItem,
  normalizePage,
  normalizeOutlinePlan
} from '../src/main/outline-schema.js';

describe('outline plan normalisation', () => {
  it('strips control characters and collapses whitespace', () => {
    expect(sanitizeText('  第一行\u0000\u0007  第二行\t\n第三行  ')).toBe('第一行 第二行 第三行');
    expect(sanitizeText('abcdef', 3)).toBe('abc');
    expect(sanitizeText(null)).toBe('');
  });

  it('coerces primitive and structured items into strings', () => {
    expect(normalizeItem('  要点  ')).toBe('要点');
    expect(normalizeItem(42)).toBe('42');
    expect(normalizeItem({ value: '85%', label: '备课效率提升' })).toBe('85%|备课效率提升');
    expect(normalizeItem({ value: '85%', label: '85%' })).toBe('85%');
    expect(normalizeItem({ text: '来自 text 字段' })).toBe('来自 text 字段');
    expect(normalizeItem(null)).toBe('');
    expect(normalizeItem(Symbol('x'))).toBe('');
  });

  it('turns a string content field into a bullet list and records a repair', () => {
    const repairs = [];
    const page = normalizePage(
      { title: '  智能备课 ', content: '要点一\n\n要点二\n  ', notes: ['第一句', '第二句'], visual: 'Growth' },
      2,
      repairs
    );
    expect(page).toEqual({
      page: 3,
      title: '智能备课',
      summary: '',
      content: ['要点一', '要点二'],
      notes: '第一句 第二句',
      visual: 'growth'
    });
    expect(repairs).toContain('第 3 页的 content 由字符串转换为要点列表');
  });

  it('repairs malformed pages, long titles and unknown motifs', () => {
    const repairs = [];
    const empty = normalizePage('not-an-object', 0, repairs);
    expect(empty).toEqual({ page: 1, title: '', summary: '', content: [], notes: '', visual: '' });
    expect(repairs[0]).toContain('第 1 页数据格式异常');

    const longTitle = '标'.repeat(80);
    const page = normalizePage({ title: longTitle, content: ['要点'], visual: 'unicorn' }, 1, repairs);
    expect(page.title.length).toBe(60);
    expect(page.visual).toBe('');
    expect(repairs.some((r) => r.includes('第 2 页标题超过 60 字'))).toBe(true);
    expect(repairs.some((r) => r.includes('视觉母题「unicorn」无效'))).toBe(true);
    expect(normalizePage({ title: '标题', content: [], motif: 'Compass' }, 0, []).visual).toBe('compass');
  });

  it('normalises a full plan: titles, page numbers and length mismatches', () => {
    const { content, repairs } = normalizeOutlinePlan(
      {
        title: '',
        outline: [
          { content: ['副标题'] },
          {},
          { title: '第三页', content: ['要点'] }
        ]
      },
      { pages: 5, topic: '城市更新' }
    );
    expect(content.title).toBe('城市更新');
    expect(content.outline.map((p) => p.page)).toEqual([1, 2, 3]);
    expect(content.outline[0].title).toBe('城市更新');
    expect(content.outline[1].title).toBe('');
    expect(repairs).toContain('AI 返回 3 页，与请求的 5 页不一致');
  });

  it('normalises key-message aliases and alternate content shapes', () => {
    const repairs = [];
    const page = normalizePage({
      title: '智能备课成为教学新常态',
      keyMessage: ' 智能备课已成日常教学基础设施 ',
      points: [
        { heading: '课前备课', description: '资源从个人积累转向全校共享' },
        { point: '课堂反馈速度显著加快' }
      ]
    }, 2, repairs);
    expect(page.summary).toBe('智能备课已成日常教学基础设施');
    expect(page.content).toEqual(['课前备课：资源从个人积累转向全校共享', '课堂反馈速度显著加快']);

    const aliasPage = normalizePage({ title: '别名', summary: '主旨', bullets: '要点甲\n要点乙' }, 3, repairs);
    expect(aliasPage.summary).toBe('主旨');
    expect(aliasPage.content).toEqual(['要点甲', '要点乙']);
  });

  it('rejects payloads without an outline array', () => {
    expect(normalizeOutlinePlan({ title: '无大纲' }).content).toBeNull();
    expect(normalizeOutlinePlan('oops').content).toBeNull();
    expect(normalizeOutlinePlan({ outline: 'nope' }).repairs).toEqual(['AI 返回的内容缺少 outline 数组']);
  });

  it('accepts a bare array and caps the deck at the page limit', () => {
    const rawList = Array.from({ length: MAX_PAGES + 5 }, (_, i) => ({ title: `第 ${i + 1} 页`, content: ['要点'] }));
    const { content, repairs } = normalizeOutlinePlan(rawList, { topic: '批量' });
    expect(content.outline.length).toBe(MAX_PAGES);
    expect(content.title).toBe('批量');
    expect(repairs.some((r) => r.includes(`超过 ${MAX_PAGES} 页上限`))).toBe(true);
  });

  it('preserves valid diagram specs and drops invalid ones', () => {
    const valid = normalizePage({
      title: '增长飞轮',
      content: ['A：1', 'B：2', 'C：3'],
      diagram: { kind: 'cycle', center: '增长', nodes: ['A：1', 'B：2', 'C：3'] }
    }, 1, []);
    expect(valid.diagram).toEqual({
      kind: 'cycle',
      variant: '',
      center: '增长',
      nodes: [{ title: 'A', body: '1' }, { title: 'B', body: '2' }, { title: 'C', body: '3' }]
    });

    const invalid = normalizePage({
      title: '普通页',
      content: ['要点'],
      diagram: { kind: 'nonexistent' }
    }, 1, []);
    expect(invalid.diagram).toBeUndefined();
  });
});
