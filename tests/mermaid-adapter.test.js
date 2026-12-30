// The bundled Mermaid parser only knows a subset of the syntax, and it used to
// fail silently: a page whose diagram could not be parsed simply showed an
// empty preview.
import { describe, it, expect } from 'vitest';
import { preloadMermaidDiagrams, getCachedMermaid } from '../src/main/mermaid-adapter.js';

async function draw(code) {
  await preloadMermaidDiagrams({ outline: [{ diagram: { kind: 'mermaid', code } }] });
  return getCachedMermaid(code);
}

describe('mermaid normalisation', () => {
  it('draws a diagram that has no declaration', async () => {
    const elements = await draw('A[甲]-->B[乙]');
    expect(elements).not.toBeNull();
    expect(elements.length).toBeGreaterThan(1);
  });

  it('draws the thick arrow', async () => {
    const elements = await draw('flowchart LR\nA[甲]-->>B[乙]');
    expect(elements).not.toBeNull();
  });

  it('draws the code a user would type by hand', async () => {
    const elements = await draw('A[输入知识点与学情]-->>B[生成分层题目]\nB-->C[教师核对删改]\nC-->D[分层发放并记录]');
    expect(elements).not.toBeNull();
    expect(elements.length).toBeGreaterThan(3);
  });

  it('keeps a declaration that is already there', async () => {
    const elements = await draw('flowchart LR\nA[甲]-->B[乙]');
    expect(elements).not.toBeNull();
  });

  it('keeps the other diagram types working', async () => {
    expect(await draw('sequenceDiagram\nAlice->>Bob: 你好')).not.toBeNull();
    expect(await draw('graph TD\nA[甲]-->B[乙]')).not.toBeNull();
  });

  it('repairs the broken node shape', async () => {
    const elements = await draw('flowchart LR\nA(甲]-->B(乙]');
    expect(elements).not.toBeNull();
  });

  it('returns nothing for an empty diagram', async () => {
    expect(await draw('')).toBeNull();
  });
});
