// Export smoke test: renders a sample deck to PDF and PNG through the real
// export-service (hidden BrowserWindow + capturePage / printToPDF).
// Run: npx electron scripts/smoke/export-smoke.cjs
// Output: SMOKE_OUT directory (default D:/Temp/opencode/export-smoke)
const { app } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT_DIR = process.env.SMOKE_OUT || 'D:/Temp/opencode/export-smoke';

const { buildExportPayload, exportDeck } = require(path.join(ROOT, 'src', 'main', 'export-service.js'));

const SAMPLE = {
  title: '数据驱动增长',
  outline: [
    { title: '数据驱动增长', summary: '年度复盘', content: ['从指标到行动', '让复盘可持续'] },
    { title: '目录', content: ['一、现状', '二、机会', '三、行动'] },
    { title: '第一部分 现状', summary: '增长进入存量竞争', content: ['获客成本持续走高'] },
    { title: '核心指标', summary: '三个关键数字说明一切', content: ['42% 留存率', '18% 转化率', '27% 复购率'] },
    { title: '三步推进路线', summary: '先试点再规模化', content: ['第一步：统一口径，建立指标字典', '第二步：小范围试点验证假设', '第三步：沉淀方法，规模化复制'] },
    { title: '致谢', content: [] }
  ]
};

async function run() {
  const started = Date.now();
  const payload = buildExportPayload({ content: SAMPLE, themeId: 'corporate', topic: '数据驱动增长' });
  const pdfPath = path.join(OUT_DIR, 'smoke-deck.pdf');
  const pngBase = path.join(OUT_DIR, 'smoke-deck.png');

  const pdfResult = await exportDeck({ format: 'pdf', filePath: pdfPath, payload });
  console.log('PDF_DONE', pdfResult && pdfResult.success, fs.existsSync(pdfPath) ? fs.statSync(pdfPath).size : -1);
  const pngResult = await exportDeck({ format: 'png', filePath: pngBase, payload });

  const checks = [];
  const pdfBuffer = fs.readFileSync(pdfPath);
  if (pdfBuffer.slice(0, 5).toString('latin1') !== '%PDF-') checks.push('pdf header missing');
  if (pdfBuffer.length < 10 * 1024) checks.push('pdf too small');
  if (pdfResult.count !== payload.model.slides.length) checks.push('pdf slide count mismatch');
  if (pngResult.outputs.length !== payload.model.slides.length) checks.push('png file count mismatch');
  const sizes = pngResult.outputs.map((file) => fs.statSync(file).size);
  if (sizes.some((size) => size < 8 * 1024)) checks.push('png file too small');

  console.log('PDF', pdfPath, pdfBuffer.length, 'bytes');
  console.log('PNG', pngResult.outputs.map((file, index) => `${path.basename(file)}=${sizes[index]}`).join(' '));
  console.log('SLIDES', payload.model.slides.map((slide) => slide.kind).join(','));
  console.log('ELAPSED_MS', Date.now() - started);
  if (checks.length > 0) {
    console.error('SMOKE_FAILED', checks.join('; '));
    app.exit(1);
    return;
  }
  console.log('SMOKE_OK');
  app.exit(0);
}

app.whenReady().then(() => {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  run().catch((err) => {
    console.error('SMOKE_FAILED', err && err.stack ? err.stack : err);
    app.exit(1);
  });
});

setTimeout(() => {
  console.error('SMOKE_TIMEOUT');
  app.exit(2);
}, 90000);
