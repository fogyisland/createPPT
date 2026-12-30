import { describe, expect, it } from 'vitest';
import rules from '../src/toc-rules.js';

describe('table of contents rules', () => {
  it('recognises the Chinese and English TOC titles', () => {
    expect(rules.isTocTitle('目录')).toBe(true);
    expect(rules.isTocTitle(' 目录 ')).toBe(true);
    expect(rules.isTocTitle('议程')).toBe(true);
    expect(rules.isTocTitle('Contents')).toBe(true);
    expect(rules.isTocTitle('agenda')).toBe(true);
    expect(rules.isTocTitle('Table of Contents')).toBe(true);
  });

  it('does not treat normal content pages as the TOC', () => {
    expect(rules.isTocTitle('核心结论')).toBe(false);
    expect(rules.isTocTitle('目录页之后的核心判断')).toBe(false);
    expect(rules.isTocTitle('')).toBe(false);
    expect(rules.isTocTitle(undefined)).toBe(false);
  });

  it('only allows the second page to be the TOC', () => {
    expect(rules.isTocPage({ title: '目录' }, 1, 6)).toBe(true);
    expect(rules.isTocPage({ title: '目录' }, 0, 6)).toBe(false);
    expect(rules.isTocPage({ title: '目录' }, 2, 6)).toBe(false);
    expect(rules.isTocPage({ title: '目录' }, 1, 1)).toBe(false);
    expect(rules.isTocPage({ title: 'AI 重写营销方式' }, 1, 6)).toBe(false);
  });
});
