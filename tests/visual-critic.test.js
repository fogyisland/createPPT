// The visual critique sends the rendered slides to the model, so the request
// has to carry them as images and the reply has to be read back.
import { describe, it, expect } from 'vitest';
import { buildMessageContent, buildChatRequestBody } from '../src/main/ai-service.js';
import {
  VISUAL_CHECKLIST,
  buildVisualCritiquePrompt,
  parseVisualCritique
} from '../src/main/visual-critic.js';

const JPEG = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';

describe('multimodal messages', () => {
  it('sends plain text when there are no images', () => {
    expect(buildMessageContent('你好', undefined)).toBe('你好');
    expect(buildMessageContent('你好', [])).toBe('你好');
  });

  it('switches to the multimodal form when images are attached', () => {
    const content = buildMessageContent('看看这几页', [JPEG, JPEG]);
    expect(Array.isArray(content)).toBe(true);
    expect(content[0]).toEqual({ type: 'text', text: '看看这几页' });
    expect(content[1]).toEqual({ type: 'image_url', image_url: { url: JPEG } });
    expect(content).toHaveLength(3);
  });

  it('ignores empty image entries', () => {
    const content = buildMessageContent('文本', ['', null, JPEG]);
    expect(content).toHaveLength(2);
  });

  it('puts the images into the request body', () => {
    const body = buildChatRequestBody({ modelName: 'm', prompt: 'p', maxTokens: 100, temperature: 0.5, images: [JPEG] });
    expect(body.messages[0].role).toBe('user');
    expect(Array.isArray(body.messages[0].content)).toBe(true);
  });
});

describe('visual critique', () => {
  it('names the pages it is showing and the checklist', () => {
    const prompt = buildVisualCritiquePrompt('主题', [
      { page: 1, title: '封面' },
      { page: 2, title: '现状' }
    ], 2);
    expect(prompt).toContain('第 1 页：封面');
    expect(prompt).toContain('第 2 页：现状');
    for (const rule of VISUAL_CHECKLIST) {
      expect(prompt).toContain(rule);
    }
  });

  it('reads the issues and keeps only pages that exist', () => {
    const critique = parseVisualCritique(
      '{"issues":[{"page":2,"severity":"high","message":"文字溢出"},{"page":9,"severity":"low","message":"越界"}],"verdict":"revise"}',
      3
    );
    expect(critique.verdict).toBe('revise');
    expect(critique.issues).toHaveLength(2);
    expect(critique.issues[0]).toMatchObject({ page: 2, severity: 'high' });
    expect(critique.issues[1].page).toBe(0);
  });

  it('reports a pass and survives a reply that is not JSON', () => {
    expect(parseVisualCritique('{"issues":[],"verdict":"pass"}', 3).verdict).toBe('pass');
    expect(parseVisualCritique('模型今天不想说话', 3).verdict).toBe('unknown');
  });
});
