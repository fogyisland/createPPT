import { describe, it, expect } from 'vitest';
import { extractOutlinePlan, repairJsonText, stripFences } from '../src/main/json-repair.js';

describe('JSON reply recovery', () => {
  it('strips markdown fences around the payload', () => {
    expect(stripFences('```json\n{"a":1}\n```')).toBe('{"a":1}');
    expect(stripFences('\uFEFF  {"a":1}  ')).toBe('{"a":1}');
  });

  it('repairs missing commas between sibling values', () => {
    const broken = '{"title":"测试","outline":[{"page":1,"title":"封面"}{"page":2,"title":"目录"}]}';
    const parsed = JSON.parse(repairJsonText(broken));
    expect(parsed.outline).toHaveLength(2);
    expect(parsed.outline[1].title).toBe('目录');
  });

  it('escapes raw newlines inside strings and drops trailing commas', () => {
    const broken = '{"title":"第一行\n第二行","outline":[{"page":1,"title":"封面",},],}';
    const parsed = JSON.parse(repairJsonText(broken));
    expect(parsed.title).toBe('第一行\n第二行');
    expect(parsed.outline).toHaveLength(1);
  });

  it('salvages complete pages from a reply truncated at the token limit', () => {
    const truncated = '{"title":"演示","outline":['
      + '{"page":1,"title":"封面","summary":"副标题","content":[]},'
      + '{"page":2,"title":"目录","content":[';

    const extracted = extractOutlinePlan(truncated);
    expect(extracted.partial).toBe(true);
    expect(extracted.plan.title).toBe('演示');
    expect(extracted.plan.outline).toEqual([
      { page: 1, title: '封面', summary: '副标题', content: [] }
    ]);
  });

  it('returns a null plan when no JSON object can be found', () => {
    const extracted = extractOutlinePlan('抱歉，我无法完成这个请求。');
    expect(extracted.plan).toBeNull();
    expect(extracted.partial).toBe(false);
  });
});
