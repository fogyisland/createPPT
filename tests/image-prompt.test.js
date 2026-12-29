import { describe, it, expect } from 'vitest';
import ImagePrompt from '../src/image-prompt.js';

describe('buildCloudImagePrompt', () => {
  const theme = { primary: '1F4E79', secondary: '2E75B6', accent: 'F2A33A' };
  const page = {
    title: 'AI 进入规模化交付阶段',
    summary: '工具试点已经结束，交付能力成为竞争分水岭',
    content: ['交付周期缩短 40%', '客户续约率提升到 92%', '模型成本下降一半']
  };

  it('combines page copy, theme colours and style anchors', () => {
    const prompt = ImagePrompt.buildCloudImagePrompt(page, theme);
    expect(prompt).toContain('页面主题：AI 进入规模化交付阶段');
    expect(prompt).toContain('核心观点：工具试点已经结束，交付能力成为竞争分水岭');
    expect(prompt).toContain('需要视觉化表达的要点：交付周期缩短 40%；客户续约率提升到 92%；模型成本下降一半');
    expect(prompt).toContain('主色 #1F4E79、辅助色 #2E75B6、点缀色 #F2A33A');
    expect(prompt).toContain('现代编辑风扁平矢量插画');
    expect(prompt).toContain('画面中不要出现任何文字');
    expect(prompt).toContain('竖版构图');
    expect(prompt).toContain('主体完全居中');
    expect(prompt).toContain('5:6');
    expect(prompt).toContain('安全区');
    expect(prompt).not.toContain('居中偏上');
  });

  it('caps the number of bullets and truncates long ones', () => {
    const longText = '这是一条非常长的要点内容'.repeat(12);
    const prompt = ImagePrompt.buildCloudImagePrompt(
      { title: '标题', content: [longText, '要点二', '要点三', '要点四'] },
      theme
    );
    expect(prompt).toContain('…');
    expect(prompt).not.toContain('要点四');
    expect(prompt).not.toContain(longText);
  });

  it('accepts object bullets and tolerates missing input', () => {
    const fromObjects = ImagePrompt.buildCloudImagePrompt(
      { title: '标题', content: [{ text: '对象要点一' }, { text: '对象要点二' }] },
      theme
    );
    expect(fromObjects).toContain('对象要点一；对象要点二');
    const empty = ImagePrompt.buildCloudImagePrompt(null, null);
    expect(empty).toContain('页面主题：演示文稿');
    expect(empty).toContain('现代编辑风扁平矢量插画');
  });

  it('omits the palette clause when the theme carries no colours', () => {
    const prompt = ImagePrompt.buildCloudImagePrompt(page, {});
    expect(prompt).not.toContain('配色严格使用');
  });
});
