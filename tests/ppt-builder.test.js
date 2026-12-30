import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { buildPPT } from '../src/main/ppt-builder.js';

const TINY_PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const sampleContent = {
  title: 'AI 测试演示',
  outline: [
    { page: 1, title: '封面', summary: '副标题', content: [] },
    { page: 2, title: '目录', summary: '', content: [] },
    {
      page: 3,
      title: '第一部分 试点路径',
      summary: '本章说明试点如何从单科走向全校',
      content: ['要点 1 的具体做法', '要点 2 的推进机制', '要点 3 的验证标准']
    }
  ]
};

let tempDir;

function crc32(buffer) {
  let crc = 0xFFFFFFFF;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xEDB88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function pngChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuffer = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function makePng(width, height) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const rowSize = width * 3 + 1;
  const raw = Buffer.alloc(rowSize * height);
  for (let y = 0; y < height; y += 1) {
    const row = y * rowSize;
    for (let x = 0; x < width; x += 1) {
      raw[row + 1 + x * 3] = Math.round((x * 255) / Math.max(width - 1, 1));
      raw[row + 2 + x * 3] = Math.round((y * 255) / Math.max(height - 1, 1));
      raw[row + 3 + x * 3] = 200;
    }
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

function readZipEntry(zipBuffer, entryName) {
  let eocd = -1;
  for (let i = zipBuffer.length - 22; i >= Math.max(0, zipBuffer.length - 66000); i -= 1) {
    if (zipBuffer.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('ZIP EOCD not found');
  const totalEntries = zipBuffer.readUInt16LE(eocd + 10);
  let offset = zipBuffer.readUInt32LE(eocd + 16);
  for (let entry = 0; entry < totalEntries; entry += 1) {
    if (zipBuffer.readUInt32LE(offset) !== 0x02014b50) throw new Error('Invalid ZIP central directory');
    const method = zipBuffer.readUInt16LE(offset + 10);
    const compressedSize = zipBuffer.readUInt32LE(offset + 20);
    const nameLength = zipBuffer.readUInt16LE(offset + 28);
    const extraLength = zipBuffer.readUInt16LE(offset + 30);
    const commentLength = zipBuffer.readUInt16LE(offset + 32);
    const localOffset = zipBuffer.readUInt32LE(offset + 42);
    const name = zipBuffer.toString('utf8', offset + 46, offset + 46 + nameLength);
    if (name === entryName) {
      const localNameLength = zipBuffer.readUInt16LE(localOffset + 26);
      const localExtraLength = zipBuffer.readUInt16LE(localOffset + 28);
      const dataStart = localOffset + 30 + localNameLength + localExtraLength;
      const data = zipBuffer.subarray(dataStart, dataStart + compressedSize);
      if (method === 0) return data.toString('utf8');
      if (method === 8) return zlib.inflateRawSync(data).toString('utf8');
      throw new Error(`Unsupported ZIP compression method ${method}`);
    }
    offset += 46 + nameLength + extraLength + commentLength;
  }
  throw new Error(`ZIP entry not found: ${entryName}`);
}

function srcRectOf(slideXml) {
  const match = slideXml.match(/<a:srcRect l="(-?\d+)" r="(-?\d+)" t="(-?\d+)" b="(-?\d+)"\/>/);
  return match ? match.slice(1).map(Number) : null;
}

async function runBuild(images, fileName, extra = {}) {
  const output = path.join(tempDir, fileName);
  const result = await buildPPT({
    content: sampleContent,
    themeId: 'corporate',
    images: images.images || images,
    ...extra,
    topic: 'AI 测试',
    saveDialog: async () => output,
    sendProgress: () => {}
  });
  return { result, output };
}

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ppt-builder-'));
});

afterEach(() => {
  if (tempDir) fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('ppt-builder buildPPT', () => {
  it('writes a non-empty pptx without images', async () => {
    const { result, output } = await runBuild({}, 'noimg.pptx');
    expect(result.success).toBe(true);
    expect(result.warnings).toEqual([]);
    expect(fs.existsSync(output)).toBe(true);
    expect(fs.statSync(output).size).toBeGreaterThan(1000);
  });

  it('embeds a local image passed for a content slide', async () => {
    const pngPath = path.join(tempDir, 'tiny.png');
    fs.writeFileSync(pngPath, Buffer.from(TINY_PNG_BASE64, 'base64'));

    const baseline = await runBuild({}, 'plain.pptx');
    const withImage = await runBuild({ 2: pngPath }, 'with-image.pptx');

    expect(withImage.result.success).toBe(true);
    expect(withImage.result.warnings).toEqual([]);
    const zipEntries = fs.readFileSync(withImage.output).toString('latin1');
    const baselineEntries = fs.readFileSync(baseline.output).toString('latin1');
    expect(zipEntries).toContain('ppt/media/image');
    expect(baselineEntries).not.toContain('ppt/media/image');
  });

  it('embeds the vector illustration next to the raster fallback', async () => {
    const raster = `data:image/jpeg;base64,${Buffer.from('fake-jpeg-bytes').toString('base64')}`;
    const vector = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1200"><rect width="10" height="10"/></svg>', 'utf8').toString('base64')}`;

    const { result, output } = await runBuild(
      { 2: raster },
      'vector.pptx',
      { imageSvgs: { 2: vector } }
    );

    expect(result.success).toBe(true);
    const entries = fs.readFileSync(output).toString('latin1');
    expect(entries).toContain('ppt/media/image');
    expect(entries).toContain('.svg');
    const slideXml = readZipEntry(fs.readFileSync(output), 'ppt/slides/slide3.xml');
    expect(slideXml).toContain('svgBlip');
  });

  it('still builds the deck and reports a warning when an image cannot be loaded', async () => {
    const { result, output } = await runBuild({ 2: 'http://127.0.0.1:1/missing.png' }, 'bad-image.pptx');
    expect(result.success).toBe(true);
    expect(result.warnings.length).toBe(1);
    expect(result.warnings[0]).toContain('图片加载失败');
    expect(fs.existsSync(output)).toBe(true);
  });

  it('returns a cancellation result when the save dialog yields no path', async () => {
    const result = await buildPPT({
      content: sampleContent,
      themeId: 'corporate',
      images: {},
      topic: 'AI 测试',
      saveDialog: async () => null,
      sendProgress: () => {}
    });
    expect(result).toEqual({ success: false, canceled: true, error: '用户取消保存' });
  });

  it('writes one slide per outline entry plus a closing slide across all layout variants', async () => {
    const content = {
      title: '多版式验证',
      outline: [
        { page: 1, title: '封面', content: ['副标题'] },
        { page: 2, title: '目录', content: [] },
        { page: 3, title: '三个要点', content: ['第一条要点内容', '第二条要点内容', '第三条要点内容'] },
        { page: 4, title: '关键数据', content: ['85%|成绩提升', '3.5倍|效率提升'] },
        { page: 5, title: '核心判断', content: ['人机协同正在成为教学新常态'] },
        { page: 6, title: '第二部分 展望', content: [] }
      ]
    };
    const output = path.join(tempDir, 'variants.pptx');
    const result = await buildPPT({
      content,
      themeId: 'ocean',
      images: {},
      topic: 'AI 测试',
      saveDialog: async () => output,
      sendProgress: () => {}
    });

    expect(result.success).toBe(true);
    const raw = fs.readFileSync(output);
    const zipEntries = raw.toString('latin1');
    const slideNames = new Set(zipEntries.match(/ppt\/slides\/slide\d+\.xml/g) || []);
    expect(slideNames.size).toBe(7);
    const closingXml = readZipEntry(raw, 'ppt/slides/slide7.xml');
    expect(closingXml).toContain('Thanks');
  expect(closingXml).toContain('感谢聆听，欢迎交流与提问');
  });

  it('renders native charts, step roadmaps and speaker notes from the outline', async () => {
    const content = {
      title: '智能教育全景方案',
      outline: [
        { page: 1, title: '封面', content: ['一句话副标题'], notes: '各位领导好，今天汇报智能教育方案。' },
        { page: 2, title: '目录', content: [] },
        { page: 3, title: '第一部分 现状洞察', summary: '现状的核心矛盾是覆盖不均', content: [] },
        {
          page: 4,
          title: '各环节渗透率不均衡',
          summary: '课前备课渗透率最高，学情分析明显滞后',
          content: ['课前备课|85%', '课后批改|70%', '学情分析|60%'],
          notes: '图表说明：课前备课使用率最高。'
        },
        {
          page: 5,
          title: '三阶段落地路径',
          summary: '从试点验证到常态运营，分三步推进落地',
          content: [
            '第一阶段 试点验证：选取 2–3 个学科跑通流程',
            '第二阶段 全面培训：覆盖全体教师并沉淀模板',
            '第三阶段 常态运营：建立月度复盘机制'
          ]
        },
        { page: 6, title: '第二部分 行动展望', summary: '下一阶段要把机制固化到日常教学', content: [] }
      ]
    };
    const output = path.join(tempDir, 'rich.pptx');
    const result = await buildPPT({
      content,
      themeId: 'corporate',
      images: {},
      topic: '智能教育',
      saveDialog: async () => output,
      sendProgress: () => {}
    });
    expect(result.success).toBe(true);
    expect(result.warnings).toEqual([]);
    const raw = fs.readFileSync(output);
    const slideCount = new Set(raw.toString('latin1').match(/ppt\/slides\/slide\d+\.xml/g) || []).size;
    expect(slideCount).toBe(7);

    // Slide 4 is the chart page: native editable bar chart with the parsed values.
    const chartXml = readZipEntry(raw, 'ppt/charts/chart1.xml');
    expect(chartXml).toContain('<c:barChart');
    expect(chartXml).toContain('课前备课');
    expect(chartXml).toContain('<c:v>85</c:v>');
    expect(readZipEntry(raw, 'ppt/slides/slide4.xml')).toContain('KEY INSIGHT');

    // Slide 5 is the step roadmap.
    const stepsXml = readZipEntry(raw, 'ppt/slides/slide5.xml');
    expect(stepsXml).toContain('试点验证');
    expect(stepsXml).toContain('常态运营');

    // Explicit notes on slides 1 and 4, derived notes elsewhere.
    expect(readZipEntry(raw, 'ppt/notesSlides/notesSlide1.xml')).toContain('各位领导好');
    expect(readZipEntry(raw, 'ppt/notesSlides/notesSlide4.xml')).toContain('图表说明');
    expect(readZipEntry(raw, 'ppt/notesSlides/notesSlide5.xml')).toContain('三阶段落地路径');

    // Two chapter pages turn the TOC into stripped section cards.
    const tocXml = readZipEntry(raw, 'ppt/slides/slide2.xml');
    expect(tocXml).toContain('现状洞察');
    expect(tocXml).toContain('行动展望');
  });

  it('centre-crops wide artwork in content and cover panels instead of stretching it', async () => {
    const widePng = path.join(tempDir, 'wide.png');
    fs.writeFileSync(widePng, makePng(1200, 600));

    const { result, output } = await runBuild({ 0: widePng, 2: widePng }, 'wide-image.pptx');
    expect(result.success).toBe(true);
    expect(result.warnings).toEqual([]);

    const raw = fs.readFileSync(output);
    // Content page: 2:1 artwork in the canonical 5:6 (4.6875 × 5.625 in) panel
    // -> horizontal crop only, and the picture frame still spans the full panel.
    const contentXml = readZipEntry(raw, 'ppt/slides/slide3.xml');
    expect(srcRectOf(contentXml)).toEqual([29167, 29167, 0, 0]);
    expect(contentXml).toContain('cx="4286250" cy="5143500"');

    // Cover page: 2:1 artwork in the 5:6 side panel is cropped too.
    const coverXml = readZipEntry(raw, 'ppt/slides/slide1.xml');
    const coverCrop = srcRectOf(coverXml);
    expect(coverCrop).not.toBeNull();
    expect(coverCrop[0]).toBeGreaterThan(0);
    expect(coverCrop[2]).toBe(0);
    expect(coverCrop[3]).toBe(0);
  });

  it('bleeds the illustration panel and stamps a ghost page number on summary-less image pages', async () => {
    const widePng = path.join(tempDir, 'bleed.png');
    fs.writeFileSync(widePng, makePng(1200, 600));
    const content = {
      title: '破框图文验证',
      outline: [
        { page: 1, title: '封面', content: ['副标题'] },
        { page: 2, title: '目录', content: [] },
        { page: 3, title: '现场记录', content: ['走访记录一', '访谈记录二', '观察记录三'] }
      ]
    };
    const output = path.join(tempDir, 'bleed.pptx');
    const result = await buildPPT({
      content,
      themeId: 'corporate',
      images: { 2: widePng },
      topic: '破框验证',
      saveDialog: async () => output,
      sendProgress: () => {}
    });
    expect(result.success).toBe(true);
    const slideXml = readZipEntry(fs.readFileSync(output), 'ppt/slides/slide3.xml');
    expect(slideXml).toContain('cx="4286250" cy="5143500"');
    expect(slideXml).toContain('03');
  });

  it('renders with a brand-color custom theme', async () => {
    const output = path.join(tempDir, 'custom.pptx');
    const result = await buildPPT({
      content: sampleContent,
      themeId: 'custom',
      customPrimary: '1E88E5',
      images: {},
      topic: 'AI 测试',
      saveDialog: async () => output,
      sendProgress: () => {}
    });

    expect(result.success).toBe(true);
    expect(result.warnings).toEqual([]);
    const raw = fs.readFileSync(output);
    const slideXml = [1, 2, 3, 4].map((n) => readZipEntry(raw, `ppt/slides/slide${n}.xml`)).join('\n');
    expect(slideXml.toUpperCase()).toContain('1E88E5');
  });

  it('renders line, pie and table pages natively through pptxgenjs', async () => {
    const content = {
      title: '数据与表格验证',
      outline: [
        { page: 1, title: '封面', content: ['副标题'] },
        { page: 2, title: '目录', content: [] },
        { page: 3, title: '营收增长趋势', summary: '三年营收持续增长', content: ['2022|40', '2023|55', '2024|78'] },
        { page: 4, title: '收入构成占比', summary: '硬件仍是主要收入来源', content: ['硬件|50%', '软件|30%', '服务|20%'] },
        { page: 5, title: '方案对比清单', summary: '两个方案的差异一览', content: ['维度|方案 A|方案 B', '成本|高|低', '周期|长|短'] }
      ]
    };
    const output = path.join(tempDir, 'charts-tables.pptx');
    const result = await buildPPT({
      content,
      themeId: 'corporate',
      images: {},
      topic: '数据验证',
      saveDialog: async () => output,
      sendProgress: () => {}
    });
    expect(result.success).toBe(true);
    expect(result.warnings).toEqual([]);
    const raw = fs.readFileSync(output);
    const slideNames = new Set(raw.toString('latin1').match(/ppt\/slides\/slide\d+\.xml/g) || []);
    expect(slideNames.size).toBe(6);

    const chartEntries = [...new Set(raw.toString('latin1').match(/ppt\/charts\/chart\d+\.xml/g) || [])];
    expect(chartEntries.length).toBe(2);
    const chartXml = chartEntries.map((entry) => readZipEntry(raw, entry)).join('\n');
    expect(chartXml).toContain('<c:lineChart');
    expect(chartXml).toContain('<c:pieChart');

    const tableXml = readZipEntry(raw, 'ppt/slides/slide5.xml');
    expect(tableXml).toContain('<a:tbl>');
    expect(tableXml).toContain('方案 A');
    expect(tableXml).toContain('周期');
  });

  it('writes English layout labels and closing copy when language is en', async () => {
    const content = {
      title: 'AI Growth in Education',
      outline: [
        { page: 1, title: 'Cover', content: ['A practical outlook'] },
        { page: 2, title: 'Contents', content: [] },
        { page: 3, title: 'Key metrics', summary: 'Three numbers tell the story', content: ['92%|retention', '3x|faster delivery', '18|new markets'] },
        { page: 4, title: 'Growth trend', summary: 'Revenue keeps climbing', content: ['2022|40', '2023|55', '2024|78'] }
      ]
    };
    const output = path.join(tempDir, 'english.pptx');
    const result = await buildPPT({
      content,
      themeId: 'corporate',
      images: {},
      topic: 'AI Growth in Education',
      language: 'en',
      saveDialog: async () => output,
      sendProgress: () => {}
    });
    expect(result.success).toBe(true);
    const raw = fs.readFileSync(output);
    const closingXml = readZipEntry(raw, 'ppt/slides/slide5.xml');
    expect(closingXml).toContain('Thanks');
    expect(closingXml).toContain('Thank you for listening');
    const tocXml = readZipEntry(raw, 'ppt/slides/slide2.xml');
    expect(tocXml).toContain('Contents');
    expect(tocXml).toContain('<p159:morph option="byObject"/>');
    expect(readZipEntry(raw, 'ppt/slides/slide1.xml')).toContain('!!header-accent');
    expect(readZipEntry(raw, 'ppt/slides/slide3.xml')).toContain('Key message');
    expect(closingXml).toContain('!!bg-orb-1');
  });

  it('adds outline QA warnings to the build result without blocking output', async () => {
    const content = {
      title: '问题大纲',
      outline: [
        { page: 1, title: '封面', content: ['副标题'] },
        { page: 2, title: '目录', content: [] },
        { page: 3, title: '待补充的页面', content: ['Lorem ipsum dolor sit amet'] }
      ]
    };
    const output = path.join(tempDir, 'qa.pptx');
    const result = await buildPPT({
      content,
      themeId: 'corporate',
      images: {},
      topic: 'QA',
      saveDialog: async () => output,
      sendProgress: () => {}
    });

    expect(result.success).toBe(true);
    expect(result.warnings.some((w) => w.includes('占位文本'))).toBe(true);
    expect(fs.existsSync(output)).toBe(true);
  });
});
