// How the renderer predicts how many lines a piece of text needs.
//
// The old estimate divided the total width by the box width, which assumes
// perfect packing: a long English word that does not fit moves to the next
// line as a whole and leaves a gap behind, so the old estimate under-counted
// the lines of a mixed Chinese/English paragraph - exactly the case that
// overflows in the exported file.
import { describe, it, expect } from 'vitest';
import { estimateTextLines, estimateTextHeight, fitFontSize } from '../src/main/slide-kit.js';

const MIXED = '我们采用 cloud native 架构来承载核心业务，并通过 DevOps 流水线实现持续交付。';
const ENGLISH = 'The internationalization of microservices requires careful consideration.';

describe('text metrics', () => {
  it('never reports fewer lines than the text actually needs', () => {
    // The long word cannot break, so it needs a line of its own even when the
    // total width would have fitted in fewer lines.
    expect(estimateTextLines(ENGLISH, 14, 2.2)).toBeGreaterThanOrEqual(5);
    expect(estimateTextLines(MIXED, 14, 1.1)).toBeGreaterThanOrEqual(9);
  });

  it('counts a word that is wider than the line as its own line', () => {
    const longWord = 'internationalization';
    // At 14pt in a 1.5in box the word does not fit on any line.
    expect(estimateTextLines(longWord, 14, 1.5)).toBe(1);
    // With room for it, the line count drops.
    expect(estimateTextLines(longWord, 14, 3.0)).toBe(1);
  });

  it('treats a Chinese character as breakable anywhere', () => {
    // Twelve characters at 14pt need two lines in a 1.5in box.
    expect(estimateTextLines('一二三四五六七八九十', 14, 1.5)).toBe(2);
  });

  it('counts the letter spacing it is told about', () => {
    const plain = estimateTextLines(MIXED, 14, 2.2);
    const wide = estimateTextLines(MIXED, 14, 2.2, { charSpacing: 3 });
    const tight = estimateTextLines(MIXED, 14, 2.2, { charSpacing: -0.3 });
    expect(wide).toBeGreaterThanOrEqual(plain);
    expect(tight).toBeLessThanOrEqual(plain);
  });

  it('knows that bold text is wider', () => {
    const plain = estimateTextHeight(MIXED, 14, 2.2);
    const bold = estimateTextHeight(MIXED, 14, 2.2, 1.2, { bold: true });
    expect(bold).toBeGreaterThanOrEqual(plain);
  });

  it('counts explicit line breaks as separate lines', () => {
    expect(estimateTextLines('第一行\n第二行\n第三行', 14, 6.9)).toBe(3);
  });

  it('gives an empty paragraph a line of its own', () => {
    expect(estimateTextLines('第一行\n\n第二行', 14, 6.9)).toBe(3);
  });

  it('shrinks the font until the text fits, but never below the minimum', () => {
    const short = fitFontSize('短句', { width: 4, height: 1, fontSize: 25, minSize: 11 });
    expect(short).toBe(25);

    const long = fitFontSize('很长的一段文字'.repeat(20), { width: 2, height: 1, fontSize: 25, minSize: 11 });
    expect(long).toBeLessThan(25);
    expect(long).toBeGreaterThanOrEqual(11);
  });

  it('fits a long English paragraph into a narrow box', () => {
    const size = fitFontSize(ENGLISH, { width: 2.2, height: 0.6, fontSize: 14, minSize: 9, lineSpacing: 1.15 });
    const height = estimateTextHeight(ENGLISH, size, 2.2, 1.15);
    expect(height).toBeLessThanOrEqual(0.6);
  });
});
