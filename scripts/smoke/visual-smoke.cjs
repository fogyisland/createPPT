// Visual smoke test: renders every local illustration motif through the real
// visual-renderer module and saves PNGs for manual inspection.
// Run: npx electron scripts/smoke/visual-smoke.cjs  (output: SMOKE_OUT or D:/Temp/opencode/visual-smoke)
const { app } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT_DIR = process.env.SMOKE_OUT || 'D:/Temp/opencode/visual-smoke';
const { THEMES, createCustomTheme } = require(path.join(ROOT, 'src', 'main', 'themes.js'));
const { MOTIF_IDS } = require(path.join(ROOT, 'src', 'main', 'visual-art.js'));
const { renderVisual, disposeVisualRenderer } = require(path.join(ROOT, 'src', 'main', 'visual-renderer.js'));

async function save(theme, motif, page, index, file) {
  const started = Date.now();
  const result = await renderVisual({ theme, motif, page, index });
  const base64 = result.dataUrl.split(',')[1];
  const buffer = Buffer.from(base64, 'base64');
  fs.writeFileSync(path.join(OUT_DIR, file), buffer);
  return `${file} ${buffer.length}B ${Date.now() - started}ms motif=${result.motif}`;
}

app.whenReady().then(async () => {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const lines = [];
  for (const motif of MOTIF_IDS) {
    lines.push(await save(THEMES.corporate, motif, { title: motif, content: [] }, 0, `${motif}-corporate.png`));
  }
  for (const themeId of ['midnight', 'gold', 'mint', 'burgundy']) {
    lines.push(await save(THEMES[themeId], 'orbit', { title: themeId, content: [] }, 1, `orbit-${themeId}.png`));
  }
  lines.push(await save(createCustomTheme('#1E88E5'), 'growth', { title: 'custom' }, 2, 'growth-custom.png'));
  lines.push(await save(THEMES.nordic, '', { title: '数据驱动的增长飞轮', content: ['分析指标，复盘增长路径'] }, 3, 'auto-nordic.png'));
  console.log(lines.join('\n'));
  disposeVisualRenderer();
  app.quit();
}).catch((err) => {
  console.error('SMOKE FAILED:', err && err.stack ? err.stack : err);
  try { disposeVisualRenderer(); } catch (disposeError) { console.error('dispose error:', disposeError); }
  app.exit(1);
});
