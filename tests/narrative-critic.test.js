// The narrative critic judges the deck as a whole: what is it arguing, and do
// the pages support that argument?
import { describe, it, expect } from 'vitest';
import {
  NARRATIVE_RUBRIC,
  outlineDigest,
  buildCommitmentPrompt,
  buildCritiquePrompt,
  parseCommitment,
  parseCritique,
  criticPages
} from '../src/main/narrative-critic.js';

const outline = [
  { title: '标题页', summary: '副标题', content: [] },
  { title: '现状', summary: '一句话判断', content: ['要点一', '要点二'] },
  { title: '方案', summary: '一句话判断', content: ['要点一', '要点二'] }
];

describe('narrative critic', () => {
  it('states what the deck has to prove', () => {
    const prompt = buildCommitmentPrompt('主题', outline);
    expect(prompt).toContain('主题');
    expect(prompt).toContain('第 1 页');
    expect(prompt).toContain('第 3 页');
    expect(prompt).toContain('论点');
  });

  it('judges the pages against the commitment and a checklist', () => {
    const prompt = buildCritiquePrompt('主题', outline, { thesis: '论点', spine: ['背景', '方案'], gaps: ['缺少行动页'] });
    expect(prompt).toContain('论点：论点');
    expect(prompt).toContain('背景 → 方案');
    expect(prompt).toContain('缺少行动页');
    for (const rule of NARRATIVE_RUBRIC) {
      expect(prompt).toContain(rule);
    }
  });

  it('reads the commitment', () => {
    const parsed = parseCommitment('{"thesis":"效率提升","spine":["背景","方案"],"roles":["第 1 页：封面"],"gaps":["缺少行动页"]}');
    expect(parsed).toMatchObject({ thesis: '效率提升', spine: ['背景', '方案'], gaps: ['缺少行动页'] });
  });

  it('reads the issues and keeps only pages that exist', () => {
    const critique = parseCritique(
      '{"issues":[{"page":2,"severity":"high","message":"第 2 页没有支撑论点"},{"page":99,"severity":"low","message":"越界页码"},{"page":3,"severity":"medium","message":"缺少行动页"}],"verdict":"revise"}',
      3
    );
    expect(critique.verdict).toBe('revise');
    expect(critique.issues).toHaveLength(3);
    // A page outside the deck cannot be repaired.
    expect(critique.issues[1].page).toBe(0);
  });

  it('reports a pass when there is nothing to say', () => {
    const critique = parseCritique('{"issues":[],"verdict":"pass"}', 3);
    expect(critique.verdict).toBe('pass');
    expect(critique.issues).toEqual([]);
  });

  it('survives a reply that is not JSON', () => {
    expect(parseCritique('模型今天不想说话', 3).verdict).toBe('unknown');
    expect(parseCommitment('模型今天不想说话')).toBeNull();
  });

  it('collects the pages to repair', () => {
    const pages = criticPages([{ page: 3 }, { page: 1 }, { page: 2 }, { page: 0 }], 3);
    expect(pages).toEqual([0, 1, 2]);
  });

  it('summarises every page for the prompt', () => {
    const digest = outlineDigest(outline);
    expect(digest).toContain('标题页');
    expect(digest).toContain('要点一');
    expect(digest.split('\n')).toHaveLength(3);
  });
});
