import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  buildModelsUrls,
  extractModelIds,
  listModels,
  buildImageUrls,
  extractImageUrl,
  generateImage,
  generateContent,
  buildChatRequestBody,
  buildOutlinePrompt,
  buildThemePrompt,
  recommendTheme,
  repairContent,
  revisePage,
  buildRevisePrompt,
  parseRevisedPage,
  resolveChatEndpoint,
  resolveImageConfig
} from '../src/main/ai-service.js';

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body)
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('model list URL derivation', () => {
  it('maps chat completion endpoints to the models endpoint', () => {
    expect(buildModelsUrls('https://api.openai.com/v1/chat/completions')[0]).toBe('https://api.openai.com/v1/models');
    expect(buildModelsUrls('https://api.minimax.chat/v1/text/chatcompletion_v2')[0]).toBe('https://api.minimax.chat/v1/models');
  });

  it('supports base URLs with a version segment', () => {
    const urls = buildModelsUrls('https://example.com/api/v2/');
    expect(urls[0]).toBe('https://example.com/api/v2/models');
    expect(urls).toContain('https://example.com/v1/models');
  });

  it('rejects empty endpoints', () => {
    expect(() => buildModelsUrls('  ')).toThrow('API Endpoint');
  });
});

describe('model id extraction', () => {
  it('normalizes common response shapes', () => {
    expect(extractModelIds({ data: [{ id: 'gpt-b' }, { id: 'gpt-a' }, { id: 'gpt-a' }] })).toEqual(['gpt-a', 'gpt-b']);
    expect(extractModelIds({ models: [{ name: 'm1' }, { model: 'm2' }] })).toEqual(['m1', 'm2']);
    expect(extractModelIds(['m3', { id: 'm4' }])).toEqual(['m3', 'm4']);
    expect(extractModelIds({})).toEqual([]);
  });
});

describe('listModels', () => {
  it('sends the key and returns sorted model ids', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ data: [{ id: 'model-b' }, { id: 'model-a' }] }));
    vi.stubGlobal('fetch', fetchMock);

    const models = await listModels('https://api.openai.com/v1/chat/completions', 'sk-test');

    expect(models).toEqual(['model-a', 'model-b']);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.openai.com/v1/models');
    expect(options.headers.Authorization).toBe('Bearer sk-test');
  });

  it('tries the next candidate when one endpoint returns 404', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ error: 'not found' }, 404))
      .mockResolvedValueOnce(jsonResponse({ data: [{ id: 'fallback-model' }] }));
    vi.stubGlobal('fetch', fetchMock);

    const models = await listModels('https://example.com/custom/path', 'sk-test');

    expect(models).toEqual(['fallback-model']);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('stops immediately on unauthorized responses', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ error: 'unauthorized' }, 401));
    vi.stubGlobal('fetch', fetchMock);

    await expect(listModels('https://api.openai.com/v1/chat/completions', 'bad-key')).rejects.toThrow('401');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('requires an API key before calling the network', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(listModels('https://api.openai.com/v1', '')).rejects.toThrow('API Key');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('outline prompt and generation', () => {
  it('builds a structured prompt carrying the layout conventions', () => {
    const prompt = buildOutlinePrompt('城市更新', 12);
    expect(prompt).toContain('城市更新');
    expect(prompt).toContain('12 页');
    expect(prompt).toContain('数值|说明');
    expect(prompt).toContain('类别|数值');
    expect(prompt).toContain('第一阶段');
    expect(prompt).toContain('"notes"');
    expect(prompt).toContain('第一部分');
    expect(prompt).toContain('"visual"');
    expect(prompt).toContain('horizon');
    expect(prompt).toContain('growth');
    expect(prompt).toContain('演示文稿理论框架');
    expect(prompt).toContain('开头—主体—结尾');
    expect(prompt).toContain('Thanks');
    expect(prompt).toContain('有节才有重点');
    expect(prompt).toContain('时间线页');
    expect(prompt).toContain('分层架构页');
    expect(prompt).toContain('漏斗/金字塔页');
    expect(prompt).toContain('相邻页面的形态必须错开');
    const compact = buildOutlinePrompt('城市更新', 5);
    expect(compact).toContain('正文约 1 页');
    expect(compact).toContain('约 1 个章节页');
    expect(compact).toContain('5 页示例');
    expect(compact).toContain('Skill 结构编排判定');
    expect(compact).toContain('优先按用户要求编排');
    const pitchPrompt = buildOutlinePrompt('AI 产品路演', 8, 'pitch');
    expect(pitchPrompt).toContain('禁止放传统目录页');
    const tiny = buildOutlinePrompt('城市更新', 3);
    expect(tiny).toContain('不强制单独章节页');
  });

  it('appends uploaded reference material to the outline prompt with anti-fabrication rules', () => {
    const prompt = buildOutlinePrompt('教育信息化', 8, 'executive', {
      fileName: '调研报告.pdf',
      text: '调研覆盖 12 所学校，教师备课效率平均提升 35%。'
    });
    expect(prompt).toContain('【参考资料】');
    expect(prompt).toContain('调研报告.pdf');
    expect(prompt).toContain('不得编造或改动数字');
    expect(prompt).toContain('调研覆盖 12 所学校');

    const longText = '资料'.repeat(8000);
    const longPrompt = buildOutlinePrompt('教育信息化', 8, 'auto', { fileName: 'long.docx', text: longText });
    expect(longPrompt).toContain('前 12000 字节选');
    expect(longPrompt).not.toContain('资料'.repeat(7000));

    expect(buildOutlinePrompt('教育信息化', 8, 'auto')).not.toContain('【参考资料】');
    const fetchStub = vi.fn().mockResolvedValue(jsonResponse({
      choices: [{ message: { content: JSON.stringify({ title: '测试', outline: [{ page: 1, title: '封面' }] }) } }]
    }));
    vi.stubGlobal('fetch', fetchStub);
    return generateContent('教育信息化', 3, 'sk-test', 'https://example.com/v1', 'm', 0.7, 4000, 'auto', {
      fileName: '数据.docx', text: '原文数据'
    }).then(() => {
      const body = JSON.parse(fetchStub.mock.calls[0][1].body);
      expect(body.messages[0].content).toContain('【参考资料】');
      expect(body.messages[0].content).toContain('数据.docx');
    });
  });

  it('injects the selected content direction into the outline prompt', async () => {
    const training = buildOutlinePrompt('课堂教学改革', 10, 'training');
    expect(training).toContain('【内容方向】');
    expect(training).toContain('教学培训');
    expect(training).toContain('学员');
    expect(training).toContain('步骤演示');
    expect(training).toContain('10 页');

    const auto = buildOutlinePrompt('城市更新', 8);
    expect(auto).toContain('自动判断');
    expect(auto).toContain('先根据主题判断最合适的场景');

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({
      choices: [{ message: { content: JSON.stringify({ title: '新品发布', outline: [{ page: 1, title: '封面' }] }) } }]
    })));
    const fetchMock = global.fetch;
    await generateContent('新品发布', 4, 'sk-test', 'https://example.com/v1', 'model-x', 0.7, 4000, 'launch');
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.messages[0].content).toContain('产品发布');
    expect(body.messages[0].content).toContain('用户痛点 → 产品亮相');
  });

  it('parses the JSON outline returned by the model', async () => {
    const outline = {
      title: '测试',
      outline: [{ page: 1, title: '封面', content: ['副标题'], notes: '开场' }]
    };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({
      choices: [{ message: { content: `\`\`\`json\n${JSON.stringify(outline)}\n\`\`\`` } }]
    }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await generateContent('主题', 5, 'sk-test', 'https://example.com/v1', 'model-x', 0.7, 4000);
    expect(result).toEqual({
      title: '测试',
      outline: [{ page: 1, title: '封面', summary: '', content: ['副标题'], notes: '开场', visual: '' }]
    });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://example.com/v1/chat/completions');
    expect(options.headers.Authorization).toBe('Bearer sk-test');
    const body = JSON.parse(options.body);
    expect(body.model).toBe('model-x');
    expect(body.messages[0].content).toContain('主题：主题');
  });

  it('throws a clear error instead of fabricating placeholder pages when the reply has no JSON', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => jsonResponse({ choices: [{ message: { content: '抱歉' } }] }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(generateContent('主题', 3, 'sk-test', 'https://example.com/v1', 'model-x'))
      .rejects.toThrow('模型没有按格式返回大纲 JSON');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('retries with a larger reasoning budget when the model spent all tokens thinking', async () => {
    const outline = {
      title: 'PowerQuery 数据清洗',
      outline: [
        { page: 1, title: 'PowerQuery 数据清洗', summary: '把重复清洗变成可复用流程', content: [], notes: '开场', visual: 'flow' },
        { page: 2, title: '目录', content: [] },
        { page: 3, title: '第一部分 清洗痛点', summary: '手工清洗不可复用', content: ['每个报表重复粘贴', '步骤无法回溯'], notes: '转场', visual: 'layers' }
      ]
    };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({
        choices: [{ finish_reason: 'length', message: { content: '', reasoning_content: '先梳理大纲结构……' } }],
        usage: { completion_tokens_details: { reasoning_tokens: 4000 } }
      }))
      .mockResolvedValueOnce(jsonResponse({
        choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(outline) } }],
        usage: { completion_tokens_details: { reasoning_tokens: 1200 } }
      }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await generateContent('PowerQuery 数据清洗', 3, 'sk-test', 'https://example.com/v1', 'reasoner', 0.7, 4000);
    expect(result.title).toBe('PowerQuery 数据清洗');
    expect(result.outline).toHaveLength(3);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const firstBody = JSON.parse(fetchMock.mock.calls[0][1].body);
    const retryBody = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(firstBody.max_tokens).toBe(4000);
    expect(retryBody.max_tokens).toBe(12000);
    expect(retryBody.temperature).toBeLessThanOrEqual(0.5);
  });

  it('explains the reasoning-token cause when every attempt returns empty reasoning output', async () => {
    const reply = jsonResponse({
      choices: [{ finish_reason: 'length', message: { content: '', reasoning_content: '思考中……' } }],
      usage: { completion_tokens_details: { reasoning_tokens: 4000 } }
    });
    const fetchMock = vi.fn().mockImplementation(async () => reply);
    vi.stubGlobal('fetch', fetchMock);

    await expect(generateContent('主题', 4, 'sk-test', 'https://example.com/v1', 'reasoner', 0.7, 4000))
      .rejects.toThrow('模型只返回了思考过程，没有输出大纲');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('surfaces API errors', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ error: 'bad' }, 500));
    vi.stubGlobal('fetch', fetchMock);

    await expect(generateContent('主题', 3, 'sk-test', 'https://example.com/v1', 'model-x')).rejects.toThrow('API 500');
  });
});

describe('AI theme recommendation', () => {
  it('builds a theme prompt with topic, outline digest and options', () => {
    const prompt = buildThemePrompt('城市更新', {
      title: '城市更新',
      outline: [
        { title: '封面', content: ['副标题'] },
        { title: '数据看板', content: ['85%|覆盖率'] }
      ]
    });
    expect(prompt).toContain('城市更新');
    expect(prompt).toContain('数据看板');
    expect(prompt).toContain('corporate');
    expect(prompt).toContain('ocean');
    expect(prompt).toContain('"themeId"');
  });

  it('returns a validated theme pick from the chat endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({
      choices: [{ message: { content: '```json\n{"themeId":"ocean","reason":"教育与公益主题的清新气质"}\n```' } }]
    }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await recommendTheme({
      topic: '海洋教育',
      content: null,
      apiKey: 'sk-test',
      apiEndpoint: 'https://example.com/v1',
      modelName: 'model-x'
    });

    expect(result).toEqual({ themeId: 'ocean', reason: '教育与公益主题的清新气质' });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://example.com/v1/chat/completions');
    expect(options.headers.Authorization).toBe('Bearer sk-test');
    const body = JSON.parse(options.body);
    expect(body.temperature).toBe(0.3);
    expect(body.max_tokens).toBe(300);
  });

  it('rejects unknown theme ids returned by the model', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({
      choices: [{ message: { content: '{"themeId":"neon","reason":"太花哨"}' } }]
    })));
    await expect(recommendTheme({
      topic: '主题', content: null, apiKey: 'sk-test', apiEndpoint: 'https://example.com/v1', modelName: 'm'
    })).rejects.toThrow('AI 推荐的配色主题不存在');
  });

  it('requires an API key before calling the network', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(recommendTheme({
      topic: '主题', content: null, apiKey: '  ', apiEndpoint: 'https://example.com/v1', modelName: 'm'
    })).rejects.toThrow('API Key');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('surfaces malformed replies as errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({
      choices: [{ message: { content: '我觉得蓝色比较好看' } }]
    })));
    await expect(recommendTheme({
      topic: '主题', content: null, apiKey: 'sk-test', apiEndpoint: 'https://example.com/v1', modelName: 'm'
    })).rejects.toThrow('AI 未返回有效的主题推荐');
  });
});

describe('QA-driven repair loop', () => {
  const brokenContent = {
    title: '测试演示',
    outline: [
      { page: 1, title: '封面', content: ['副标题'], notes: '开场' },
      { page: 2, title: '目录', content: [], notes: '' },
      { page: 3, title: 'TODO 待补充的标题', content: ['Lorem ipsum dolor sit amet'], notes: '', visual: '' }
    ]
  };

  it('skips the model entirely when the outline is clean', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const clean = {
      title: '测试演示',
      outline: [
        { page: 1, title: '封面', content: ['副标题'], notes: '开场' },
        { page: 2, title: '目录', content: [], notes: '' },
        {
          page: 3,
          title: '智能备课成为教学新常态',
          summary: '智能备课已从试点工具变成日常教学基础设施',
          content: ['要点一', '要点二'],
          notes: '',
          visual: ''
        }
      ]
    };
    const result = await repairContent({
      topic: '测试', content: clean, apiKey: 'sk-test',
      apiEndpoint: 'https://example.com/v1', modelName: 'm'
    });
    expect(result).toEqual({ content: clean, repaired: false, warnings: [], repairedPages: [] });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends only flagged pages and merges the returned patches', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({
      choices: [{
        message: {
          content: JSON.stringify([{
            page: 3,
            title: '智能备课成为教学新常态',
            summary: '三条要点共同说明智能备课已成日常基础设施',
            content: ['要点一', '要点二', '要点三'],
            notes: '这里讲清楚为什么是现在。',
            visual: 'growth'
          }])
        }
      }]
    }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await repairContent({
      topic: '智能教育', content: brokenContent, apiKey: 'sk-test',
      apiEndpoint: 'https://example.com/v1', modelName: 'm'
    });

    expect(result.repaired).toBe(true);
    expect(result.repairedPages).toEqual([3]);
    expect(result.warnings).toEqual([]);
    expect(result.content.outline[2]).toMatchObject({
      page: 3,
      title: '智能备课成为教学新常态',
      summary: '三条要点共同说明智能备课已成日常基础设施',
      notes: '这里讲清楚为什么是现在。',
      visual: 'growth'
    });
    expect(result.content.outline[0].title).toBe('封面');
    const prompt = JSON.parse(fetchMock.mock.calls[0][1].body).messages[0].content;
    expect(prompt).toContain('第 3 页标题包含占位文本');
    expect(prompt).not.toContain('第 1 页数据格式异常');
    expect(prompt).toContain('"page": 3');
    expect(prompt).not.toContain('"page": 1');
  });

  it('keeps unresolved warnings after the repair attempt', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({
      choices: [{
        message: {
          content: JSON.stringify([{ page: 3, title: '仍然包含 TODO 的标题', content: ['Lorem ipsum dolor sit amet'] }])
        }
      }]
    })));
    const result = await repairContent({
      topic: '测试', content: brokenContent, apiKey: 'sk-test',
      apiEndpoint: 'https://example.com/v1', modelName: 'm'
    });
    expect(result.repaired).toBe(true);
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  it('rejects repair requests without an API key or with malformed patches', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(repairContent({
      topic: '测试', content: brokenContent, apiKey: ' ', apiEndpoint: 'https://example.com/v1', modelName: 'm'
    })).rejects.toThrow('API Key');
    expect(fetchMock).not.toHaveBeenCalled();

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({
      choices: [{ message: { content: '我已经修好了' } }]
    })));
    await expect(repairContent({
      topic: '测试', content: brokenContent, apiKey: 'sk-test', apiEndpoint: 'https://example.com/v1', modelName: 'm'
    })).rejects.toThrow('AI 未返回有效的修复结果');
  });
});

describe('single-page revision', () => {
  const basePage = {
    page: 3,
    title: '智能备课成为教学新常态',
    summary: '智能备课已从试点工具变成日常教学基础设施',
    content: ['要点一', '要点二'],
    notes: '原备注',
    visual: 'growth'
  };

  it('builds a prompt with the current page, instruction and conventions', () => {
    const prompt = buildRevisePrompt('智能教育', basePage, 3, '压缩成 3 条');
    expect(prompt).toContain('智能教育');
    expect(prompt).toContain('第 3 页');
    expect(prompt).toContain('"title": "智能备课成为教学新常态"');
    expect(prompt).toContain('"summary": "智能备课已从试点工具变成日常教学基础设施"');
    expect(prompt).toContain('"visual": "growth"');
    expect(prompt).toContain('修改要求：压缩成 3 条');
    expect(prompt).toContain('内容方向：自动判断');
    expect(prompt).toContain('数值|说明');
    expect(prompt).toContain('horizon');

    const pitched = buildRevisePrompt('智能教育', basePage, 3, '压缩成 3 条', 'pitch');
    expect(pitched).toContain('内容方向：商业路演');
    expect(pitched).toContain('投资人');
  });

  it('revises a single page and normalises the reply', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({
      choices: [{
        message: {
          content: '```json\n{"title":"三条要点版","summary":"三条要点概括了核心判断","content":["要点一","要点二","要点三"],"notes":"口语讲解","visual":"growth"}\n```'
        }
      }]
    }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await revisePage({
      topic: '智能教育', page: basePage, pageNum: 3, instruction: '压缩成 3 条',
      apiKey: 'sk-test', apiEndpoint: 'https://example.com/v1', modelName: 'm', temperature: 0.9
    });

    expect(result).toEqual({
      page: {
        page: 3,
        title: '三条要点版',
        summary: '三条要点概括了核心判断',
        content: ['要点一', '要点二', '要点三'],
        notes: '口语讲解',
        visual: 'growth'
      }
    });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.temperature).toBe(0.55);
    expect(body.max_tokens).toBe(2000);
    expect(body.messages[0].content).toContain('压缩成 3 条');
    expect(body.messages[0].content).not.toContain('第 4 页');
  });

  it('keeps untouched fields from the current page when the reply is partial', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({
      choices: [{ message: { content: '{"content":"要点甲\\n要点乙"}' } }]
    })));

    const result = await revisePage({
      topic: '测试', page: basePage, pageNum: 4, instruction: '拆成两条',
      apiKey: 'sk-test', apiEndpoint: 'https://example.com/v1', modelName: 'm'
    });

    expect(result.page).toEqual({
      page: 4,
      title: '智能备课成为教学新常态',
      summary: '智能备课已从试点工具变成日常教学基础设施',
      content: ['要点甲', '要点乙'],
      notes: '原备注',
      visual: 'growth'
    });
  });

  it('rejects missing keys, empty instructions and unparsable replies', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const common = { topic: '测试', page: basePage, pageNum: 3, apiEndpoint: 'https://example.com/v1', modelName: 'm' };

    await expect(revisePage({ ...common, instruction: '改短', apiKey: ' ' })).rejects.toThrow('API Key');
    await expect(revisePage({ ...common, instruction: '  ', apiKey: 'sk-test' })).rejects.toThrow('修改要求');
    expect(fetchMock).not.toHaveBeenCalled();

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({
      choices: [{ message: { content: '已经改好了' } }]
    })));
    await expect(revisePage({ ...common, instruction: '改短', apiKey: 'sk-test' }))
      .rejects.toThrow('AI 未返回有效的改稿结果');

    expect(() => parseRevisedPage('{broken}', basePage, 3)).toThrow('无法解析');
  });
});

describe('chat endpoint resolution', () => {
  it('appends chat/completions to a bare version base URL', () => {
    expect(resolveChatEndpoint('https://vectide.cn/v1')).toBe('https://vectide.cn/v1/chat/completions');
    expect(resolveChatEndpoint('https://api.openai.com')).toBe('https://api.openai.com/v1/chat/completions');
  });

  it('keeps explicit endpoints unchanged', () => {
    expect(resolveChatEndpoint('https://api.minimax.chat/v1/text/chatcompletion_v2')).toBe('https://api.minimax.chat/v1/text/chatcompletion_v2');
    expect(resolveChatEndpoint('https://api.openai.com/v1/chat/completions')).toBe('https://api.openai.com/v1/chat/completions');
  });
});

describe('image endpoint and response handling', () => {
  it('derives images/generations from a base URL and keeps explicit endpoints first', () => {
    expect(buildImageUrls('https://vectide.cn/v1')[0]).toBe('https://vectide.cn/v1/images/generations');
    expect(buildImageUrls('https://api.minimax.chat/v1/image_generation')[0]).toBe('https://api.minimax.chat/v1/image_generation');
  });

  it('derives images/generations from a full chat completions endpoint', () => {
    const urls = buildImageUrls('https://api.minimax.chat/v1/text/chatcompletion_v2');
    expect(urls[0]).toBe('https://api.minimax.chat/v1/images/generations');
    expect(buildImageUrls('https://proxy.example.com/openai/v1')[0]).toBe('https://proxy.example.com/openai/v1/images/generations');
  });

  it('never targets chat endpoints or bare bases with an image body', () => {
    const expected = ['https://vectide.cn/v1/images/generations', 'https://vectide.cn/images/generations'];
    expect(buildImageUrls('https://vectide.cn/v1/chat/completions')).toEqual(expected);
    expect(buildImageUrls('https://vectide.cn/v1')).toEqual(expected);
    expect(buildImageUrls('https://api.minimax.chat/v1/image_generation')[0]).toBe('https://api.minimax.chat/v1/image_generation');
    expect(buildImageUrls('https://proxy.example.com/custom/gen')).toContain('https://proxy.example.com/custom/gen');
  });

  it('resolves shared mode from model service fields', () => {
    const saved = {
      imageConfigMode: 'shared',
      apiEndpoint: 'https://main/v1',
      apiKey: 'sk-main',
      modelName: 'main-model',
      imageApiEndpoint: 'https://image/v1',
      imageApiKey: 'sk-image',
      imageModel: 'image-model'
    };
    expect(resolveImageConfig({}, saved)).toEqual({
      mode: 'shared',
      endpoint: 'https://main/v1',
      key: 'sk-main',
      model: 'main-model'
    });
    expect(resolveImageConfig({ mode: 'shared', imageEndpoint: 'https://ui/v1', imageKey: 'sk-ui', imageModel: 'ui-model' }, saved)).toEqual({
      mode: 'shared',
      endpoint: 'https://ui/v1',
      key: 'sk-ui',
      model: 'ui-model'
    });
  });

  it('resolves independent mode and falls back to the shared key when image key is blank', () => {
    const saved = {
      imageConfigMode: 'independent',
      apiEndpoint: 'https://main/v1',
      apiKey: 'sk-main',
      modelName: 'main-model',
      imageApiEndpoint: 'https://image/v1',
      imageApiKey: '',
      imageModel: 'image-model'
    };
    expect(resolveImageConfig({}, saved)).toEqual({
      mode: 'independent',
      endpoint: 'https://image/v1',
      key: 'sk-main',
      model: 'image-model'
    });
    expect(resolveImageConfig({ mode: 'independent' }, { ...saved, imageApiKey: 'sk-image' })).toEqual({
      mode: 'independent',
      endpoint: 'https://image/v1',
      key: 'sk-image',
      model: 'image-model'
    });
  });

  it('extracts image URLs from common provider shapes', () => {
    expect(extractImageUrl({ data: [{ url: 'https://img/a.png' }] })).toBe('https://img/a.png');
    expect(extractImageUrl({ data: { image_urls: ['https://img/b.png'] } })).toBe('https://img/b.png');
    expect(extractImageUrl({ images: [{ image_url: { url: 'https://img/c.png' } }] })).toBe('https://img/c.png');
    expect(extractImageUrl({ data: [{ b64_json: 'AAAA' }] })).toBe('data:image/png;base64,AAAA');
    expect(extractImageUrl({})).toBe('');
  });

  it('posts to the derived endpoint and returns the image URL', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ data: [{ url: 'https://img/result.png' }] }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await generateImage('a cat', 'https://vectide.cn/v1', 'gpt-image-1', 'sk-test');

    expect(result).toEqual({ success: true, imageUrl: 'https://img/result.png' });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://vectide.cn/v1/images/generations');
    expect(JSON.parse(options.body)).toEqual({ model: 'gpt-image-1', prompt: 'a cat', n: 1, size: '1024x1536' });
  });

  it('flags an API key accidentally pasted into the model field', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const result = await generateImage('a cat', 'https://vectide.cn/v1', 'sk-1234567890abcdef1234', 'sk-test');

    expect(result.success).toBe(false);
    expect(result.error).toContain('API Key');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('parses gateway JSON errors and marks 400 responses as fatal', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      text: async () => JSON.stringify({
        request_id: 'req_1',
        error: { message: 'messages 字段格式错误，必须是消息数组', code: 'VectorTide_invalid_messages' }
      })
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await generateImage('a cat', 'https://vectide.cn/v1', 'gpt-image-1', 'sk-test');

    expect(result.success).toBe(false);
    expect(result.fatal).toBe(true);
    expect(result.error).toContain('API 400: messages 字段格式错误，必须是消息数组');
    expect(result.error).toContain('本地生图');
    expect(fetchMock.mock.calls.every(([url]) => !/chat\/completions$/.test(url))).toBe(true);
    expect(fetchMock.mock.calls.every(([url]) => url !== 'https://vectide.cn/v1')).toBe(true);
  });

  it('degrades optional image params body by body when a gateway rejects them', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        text: async () => JSON.stringify({ error: { message: '请求参数值或格式不受支持', code: 'VectorTide_invalid_request' } })
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 422,
        text: async () => JSON.stringify({ error: { message: 'aspect_ratio 不支持', code: 'invalid' } })
      })
      .mockResolvedValueOnce(jsonResponse({ data: [{ url: 'https://img/result.png' }] }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await generateImage('a cat', 'https://vectide.cn/v1', 'image-01', 'sk-test');

    expect(result).toEqual({ success: true, imageUrl: 'https://img/result.png' });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[0][0]).toBe('https://vectide.cn/v1/images/generations');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ model: 'image-01', prompt: 'a cat', n: 1, size: '1024x1536' });
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ model: 'image-01', prompt: 'a cat', n: 1, aspect_ratio: '2:3' });
    expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toEqual({ model: 'image-01', prompt: 'a cat', n: 1 });
  });

  it('skips 404 candidates and surfaces the informative provider error', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 404, text: async () => 'not found' })
      .mockResolvedValue({ ok: false, status: 400, text: async () => 'model not found' });
    vi.stubGlobal('fetch', fetchMock);

    const result = await generateImage('a cat', 'https://probe.example.com/v1', 'bad-model', 'sk-test');

    expect(result.success).toBe(false);
    expect(result.fatal).toBe(true);
    expect(result.error).toContain('API 400');
    expect(result.error).toContain('model not found');
    expect(fetchMock.mock.calls[0][0]).toBe('https://probe.example.com/v1/images/generations');
    expect(fetchMock.mock.calls[1][0]).toBe('https://probe.example.com/images/generations');
    expect(fetchMock.mock.calls.some(([url]) => url === 'https://probe.example.com/v1')).toBe(false);
  });

  it('retries transient 5xx responses before reporting a failure', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 503, headers: { get: () => null }, text: async () => 'busy' })
      .mockResolvedValueOnce(jsonResponse({ data: [{ url: 'https://img/retry.png' }] }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await generateImage('a cat', 'https://retry.example.com/v1', 'gpt-image-1', 'sk-test');

    expect(result).toEqual({ success: true, imageUrl: 'https://img/retry.png' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe('https://retry.example.com/v1/images/generations');
    expect(fetchMock.mock.calls[1][0]).toBe('https://retry.example.com/v1/images/generations');
  });

  it('stops immediately on auth failures', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 401, text: async () => 'unauthorized' });
    vi.stubGlobal('fetch', fetchMock);

    const result = await generateImage('a cat', 'https://probe.example.com/v1', 'gpt-image-1', 'sk-bad');

    expect(result).toEqual({ success: false, fatal: true, error: 'API 401: API Key 无效或无生图权限' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reports cancellation when the caller aborts an in-flight image request', async () => {
    const fetchMock = vi.fn((url, options) => {
      expect(options.signal.aborted).toBe(true);
      const abortError = new Error('The operation was aborted');
      abortError.name = 'AbortError';
      return Promise.reject(abortError);
    });
    vi.stubGlobal('fetch', fetchMock);
    const controller = new AbortController();
    controller.abort();

    const result = await generateImage('a cat', 'https://probe.example.com/v1', 'gpt-image-1', 'sk-test', controller.signal);

    expect(result).toEqual({ success: false, canceled: true, error: '已取消' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('reasoning effort control', () => {
  const outline = {
    title: 'PowerQuery 数据清洗',
    outline: [
      { page: 1, title: 'PowerQuery 数据清洗', summary: '把重复清洗变成可复用流程', content: [], notes: '开场', visual: 'flow' },
      { page: 2, title: '目录', content: [] },
      { page: 3, title: '第一部分 清洗痛点', summary: '手工清洗不可复用', content: ['每个报表重复粘贴', '步骤无法回溯'], notes: '转场', visual: 'layers' }
    ]
  };

  it('sends reasoning_effort=none by default and omits it when set to default', () => {
    const base = { modelName: 'm', prompt: 'p', maxTokens: 4000, temperature: 0.7 };
    expect(buildChatRequestBody({ ...base, reasoningEffort: 'none' }).reasoning_effort).toBe('none');
    expect(buildChatRequestBody({ ...base, reasoningEffort: 'high' }).reasoning_effort).toBe('high');
    expect(buildChatRequestBody({ ...base, reasoningEffort: 'default' })).not.toHaveProperty('reasoning_effort');
    expect(buildChatRequestBody({ ...base, reasoningEffort: 'bogus' })).not.toHaveProperty('reasoning_effort');
  });

  it('turns thinking off by default when generating an outline', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({
      choices: [{ message: { content: JSON.stringify(outline) } }]
    }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await generateContent('PowerQuery 数据清洗', 3, 'sk-test', 'https://example.com/v1', 'model-x', 0.7, 4000);
    expect(result.outline).toHaveLength(3);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.reasoning_effort).toBe('none');
  });

  it('retries without reasoning_effort when the gateway rejects the field with 400', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ error: { message: 'Unrecognized request argument: reasoning_effort' } }, 400))
      .mockResolvedValueOnce(jsonResponse({ choices: [{ message: { content: JSON.stringify(outline) } }] }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await generateContent('PowerQuery 数据清洗', 3, 'sk-test', 'https://example.com/v1', 'model-x', 0.7, 4000);
    expect(result.outline).toHaveLength(3);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const firstBody = JSON.parse(fetchMock.mock.calls[0][1].body);
    const secondBody = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(firstBody.reasoning_effort).toBe('none');
    expect(secondBody.reasoning_effort).toBeUndefined();
  });

  it('forwards reasoning effort through revise requests', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({
      choices: [{ message: { content: JSON.stringify({ title: '改写标题', summary: '一句话主旨说明当前问题', content: ['要点一说明', '要点二说明', '要点三说明'], notes: '讲解要点', visual: 'flow' }) } }]
    }));
    vi.stubGlobal('fetch', fetchMock);

    await revisePage({
      topic: '主题', page: { title: '旧标题', summary: '旧主旨', content: ['旧要点'], notes: '备注' },
      pageNum: 3, instruction: '改短', apiKey: 'sk-test', apiEndpoint: 'https://example.com/v1',
      modelName: 'model-x', reasoningEffort: 'high'
    });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).reasoning_effort).toBe('high');
  });

  it('never shrinks a large max_tokens budget (1M) during a reasoning retry', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({
        choices: [{ finish_reason: 'length', message: { content: '', reasoning_content: '长时间思考……' } }],
        usage: { completion_tokens_details: { reasoning_tokens: 1000000 } }
      }))
      .mockResolvedValueOnce(jsonResponse({
        choices: [{ message: { content: JSON.stringify(outline) } }]
      }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await generateContent('PowerQuery 数据清洗', 3, 'sk-test', 'https://example.com/v1', 'model-x', 0.7, 1000000);
    expect(result.outline).toHaveLength(3);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).max_tokens).toBe(1000000);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).max_tokens).toBe(1000000);
  });

  it('builds dynamic SVG prompts and sanitizes unsafe SVG output', async () => {
    const { buildDynamicSvgPrompt, extractSafeSvg } = await import('../src/main/ai-service.js');
    const prompt = buildDynamicSvgPrompt({
      topic: 'AI 算力平台',
      page: { title: '异构算力调度架构', summary: '统一调度 GPU 与 NPU 资源', content: ['弹性扩缩容', '低延迟通信'] },
      theme: { primary: '1E3A8A', secondary: '0F172A', accent: '38BDF8', bg: '0B1220' }
    });
    expect(prompt).toContain('异构算力调度架构');
    expect(prompt).toContain('viewBox="0 0 1000 1200"');

    const dirty = '```xml\n<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>evil()</script><rect width="100" height="100" fill="#1E3A8A"/><foreignObject>bad</foreignObject></svg>\n```';
    const clean = extractSafeSvg(dirty);
    expect(clean).toContain('<svg');
    expect(clean).toContain('viewBox="0 0 1000 1200"');
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('onload=');
    expect(clean).not.toContain('foreignObject');
  });
});
