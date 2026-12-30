import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  KIND_IDS,
  normalizeDiagramSpec,
  resolveDiagram,
  buildDiagramShapes
} from '../src/main/diagram-engine.js';
import { preloadMermaidDiagrams } from '../src/main/mermaid-adapter.js';
import { preloadInfographics } from '../src/main/infographic-adapter.js';
import { sketchify, HAND_FONT } from '../src/main/diagram-sketch.js';
import { diagramToSvg, drawDiagramPptx } from '../src/main/diagram-render.js';
import { resolveTheme } from '../src/main/themes.js';
import { selectContentLayout } from '../src/main/slide-layouts.js';
import { buildPreviewModel } from '../src/main/slide-preview.js';
import { buildPPT } from '../src/main/ppt-builder.js';
import PptxGenJS from 'pptxgenjs';

const theme = resolveTheme('corporate');

describe('semantic diagram engine', () => {
  it('normalizes valid diagram specs and rejects invalid ones', () => {
    expect(normalizeDiagramSpec(null)).toBeNull();
    expect(normalizeDiagramSpec({ kind: 'unknown', nodes: ['A'] })).toBeNull();

    const spec = normalizeDiagramSpec({
      type: 'Cycle',
      variant: 'chain',
      center: '飞轮',
      nodes: ['计划：确定目标', { title: '执行', body: '推进落地' }, '复盘：总结经验']
    });
    expect(spec).toEqual({
      kind: 'cycle',
      variant: 'chain',
      center: '飞轮',
      nodes: [
        { title: '计划', body: '确定目标' },
        { title: '执行', body: '推进落地' },
        { title: '复盘', body: '总结经验' }
      ]
    });
  });

  it('infers diagram kind from title keywords when no explicit spec is provided', () => {
    const page = { title: '增长飞轮闭环模型', summary: '四个核心环节持续驱动增长' };
    const items = ['拉新：渠道投放', '激活：首单转化', '留存：会员运营', '推荐：裂变传播'];
    const spec = resolveDiagram(page, items);
    expect(spec).not.toBeNull();
    expect(spec.kind).toBe('cycle');
    expect(spec.nodes).toHaveLength(4);
  });

  it('builds non-empty geometry shapes for every shape based diagram kind', () => {
    const samples = {
      cycle: ['规划：设定目标', '执行：落地推进', '检查：数据复盘', '改进：迭代优化'],
      hub: ['数据：采集治理', '算法：模型训练', '算力：弹性调度', '应用：业务赋能'],
      quadrant: ['高价值高紧急：立即执行', '高价值低紧急：重点规划', '低价值高紧急：授权处理', '低价值低紧急：延后清理'],
      venn: ['技术能力：大模型与工程', '业务场景：真实痛点', '商业闭环：可持续变现'],
      tree: ['总公司：集团总部', '研发中心：产品与技术', '运营中心：增长与服务', '职能中心：财务与人力'],
      stairs: ['阶段一：试点验证', '阶段二：局部推广', '阶段三：全面复制'],
      pyramid: ['愿景层：长期目标', '战略层：核心打法', '执行层：日常运营'],
      pillars: ['组织保障：跨部门协同', '技术底座：统一数据平台', '机制激励：绩效闭环'],
      zigzag: ['Q1：基建', 'Q2：试点', 'Q3：放量', 'Q4：闭环'],
      versus: [{ title: '传统模式', children: ['人工汇总', '周期长'] }, { title: 'AI 模式', children: ['自动生成', '秒级输出'] }],
      grid: ['安全：权限隔离', '性能：毫秒响应', '扩展：插件化', '体验：所见即所得']
    };
    for (const kind of KIND_IDS) {
      if (kind === 'mermaid' || kind === 'infographic' || kind === 'vega') continue;
      const spec = resolveDiagram({
        diagram: { kind, center: '核心', overlap: '最佳区', axes: { x: ['低', '高'], y: ['弱', '强'] } }
      }, samples[kind]);
      const result = buildDiagramShapes({ spec, theme, pageNum: 3, title: '测试页' });
      expect(result).not.toBeNull();
      expect(result.kind).toBe(kind);
      expect(result.shapes.length).toBeGreaterThan(3);
    }
  });

  it('rotates nodeStyle / variant across adjacent pages', () => {
    const spec = resolveDiagram({ diagram: { kind: 'cycle' } }, ['A：1', 'B：2', 'C：3']);
    const r1 = buildDiagramShapes({ spec, theme, pageNum: 2, title: '闭环' });
    const r2 = buildDiagramShapes({ spec, theme, pageNum: 3, title: '闭环' });
    expect(r1.variant).not.toBe(r2.variant);
    expect(r1.nodeStyle).not.toBe(r2.nodeStyle);
  });

  it('sketchify produces deterministic wobbly paths and switches font to KaiTi', () => {
    const spec = resolveDiagram({ diagram: { kind: 'pillars' } }, ['支柱1：说明', '支柱2：说明', '支柱3：说明']);
    const clean = buildDiagramShapes({ spec, theme, pageNum: 4, title: '三大支柱' });
    const sketchA = sketchify(clean.shapes, { seed: clean.seed, roughness: 1 });
    const sketchB = sketchify(clean.shapes, { seed: clean.seed, roughness: 1 });
    expect(sketchA).toEqual(sketchB);
    const textShapes = sketchA.filter((s) => s.t === 'text');
    expect(textShapes.length).toBeGreaterThan(0);
    expect(textShapes.every((s) => s.font === HAND_FONT)).toBe(true);
    expect(sketchA.some((s) => s.t === 'path')).toBe(true);
  });

  it('renders both SVG and native PPTX shapes in clean and sketch modes', async () => {
    const spec = resolveDiagram({ diagram: { kind: 'quadrant' } }, ['Q1：A', 'Q2：B', 'Q3：C', 'Q4：D']);
    const result = buildDiagramShapes({ spec, theme, pageNum: 2, title: '四象限分析' });

    const svgClean = diagramToSvg(result, theme, { style: 'clean' });
    const svgSketch = diagramToSvg(result, theme, { style: 'sketch' });
    expect(svgClean).toContain('<svg');
    expect(svgSketch).toContain('<svg');
    expect(svgSketch).not.toBe(svgClean);

    const pptx = new PptxGenJS();
    pptx.layout = 'LAYOUT_16x9';
    const slide = pptx.addSlide();
    drawDiagramPptx(slide, pptx, result, theme, { style: 'sketch' });
    const buf = await pptx.write({ outputType: 'nodebuffer' });
    expect(buf.length).toBeGreaterThan(1000);
  });

  it('integrates with slide-layouts and slide-preview without breaking image precedence', () => {
    const page = {
      title: '技术架构体系拆解',
      summary: '三层协同支撑业务',
      content: ['核心：总控中枢', '接入层：多端网关', '计算层：分布式引擎', '存储层：湖仓一体'],
      diagram: { kind: 'tree' }
    };
    expect(selectContentLayout(page, page.content, false)).toBe('diagram');
    expect(selectContentLayout(page, page.content, true)).toBe('diagram');

    const model = buildPreviewModel({
      content: {
        title: '测试演示',
        outline: [
          { page: 1, title: '封面', summary: '副标题', content: [] },
          page
        ]
      },
      diagramStyle: 'sketch'
    });
    expect(model.slides[1].layout).toBe('diagram');
    expect(model.slides[1].diagramKind).toBe('tree');
    expect(model.slides[1].diagramStyle).toBe('sketch');
    expect(model.slides[1].diagramSvg).toContain('<svg');
  });

  it('parses Mermaid flowchart & sequence diagrams into SVG, sketch, and native PPTX', async () => {
    const content = {
      title: 'Mermaid 集成演示',
      outline: [
        { page: 1, title: '封面', summary: '副标题', content: [] },
        {
          page: 2,
          title: '核心审批流程',
          summary: '自动流转与分支判断',
          content: [],
          diagram: {
            kind: 'mermaid',
            code: 'flowchart LR\nA[提交申请] --> B{风控校验}\nB -->|通过| C[自动放款]\nB -->|拒绝| D[人工复核]'
          }
        },
        {
          page: 3,
          title: '服务调用时序',
          summary: '网关与下游协作',
          content: [],
          mermaid: 'sequenceDiagram\nClient->>Gateway: 请求\nGateway->>Service: 转发\nService-->>Client: 响应'
        }
      ]
    };

    await preloadMermaidDiagrams(content);
    const model = buildPreviewModel({ content, diagramStyle: 'sketch' });
    expect(model.slides[1].layout).toBe('diagram');
    expect(model.slides[1].diagramKind).toBe('mermaid');
    expect(model.slides[1].diagramSvg).toContain('风控校验');
    expect(model.slides[2].layout).toBe('diagram');
    expect(model.slides[2].diagramSvg).toContain('Gateway');

    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mermaid-ppt-'));
    try {
      const out = path.join(tempDir, 'mermaid.pptx');
      const res = await buildPPT({
        content,
        themeId: 'corporate',
        diagramStyle: 'sketch',
        saveDialog: async () => out,
        sendProgress: () => {}
      });
      expect(res.success).toBe(true);
      expect(fs.statSync(out).size).toBeGreaterThan(2000);
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('renders AntV Infographic DSL offline without remote fonts into preview & PPTX', async () => {
    const content = {
      title: 'Infographic 演示',
      outline: [
        { page: 1, title: '封面', summary: '副标题', content: [] },
        {
          page: 2,
          title: '产品演进路线',
          summary: '三个核心里程碑',
          content: [],
          diagram: {
            kind: 'infographic',
            syntax: [
              'infographic list-zigzag-up-compact-card',
              'data',
              '  title 演进路径',
              '  lists',
              '    - label 阶段一',
              '      desc 试点验证',
              '    - label 阶段二',
              '      desc 全面推广',
              '    - label 阶段三',
              '      desc 规模复制'
            ].join('\n')
          }
        }
      ]
    };

    await preloadInfographics(content, theme, 'sketch');
    const model = buildPreviewModel({ content, diagramStyle: 'sketch' });
    expect(model.slides[1].layout).toBe('diagram');
    expect(model.slides[1].diagramKind).toBe('infographic');
    expect(model.slides[1].diagramSvg).toContain('<svg');
    expect(model.slides[1].diagramSvg).not.toContain('assets.antv.antgroup.com');

    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'infographic-ppt-'));
    try {
      const out = path.join(tempDir, 'infographic.pptx');
      const res = await buildPPT({
        content,
        themeId: 'corporate',
        diagramStyle: 'sketch',
        saveDialog: async () => out,
        sendProgress: () => {}
      });
      expect(res.success).toBe(true);
      expect(fs.statSync(out).size).toBeGreaterThan(2000);
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
