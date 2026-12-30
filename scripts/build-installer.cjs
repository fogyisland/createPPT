// Builds the Windows installers and keeps the project folder clean.
//
// Why this exists: electron-builder writes several hundred megabytes into
// its output directory, and the file scanner of the machine (and a cloud
// sync client that watches the project folder) grabs the files the moment
// they appear. The build then fails with EBUSY on its own output.
//
// Two things follow from that:
//   1. the build runs outside the project folder, so a failing build never
//      leaves hundreds of megabytes of rubbish inside the repository
//   2. the run is retried, because a scanner lock is transient
//
// Run: npm run build:ppt
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.resolve(__dirname, '..');
const distDir = path.join(root, 'dist');
const ATTEMPTS = 4;

// The artifacts that belong in dist/ after the build.
const ARTIFACTS = [
  'Booming-AI-PPT-1.0.0-Setup.exe',
  'Booming-AI-PPT-1.0.0-Setup.exe.blockmap',
  'Booming-AI-PPT-1.0.0-Portable.exe',
  'latest.yml'
];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// A scratch directory outside the project: the sync client of the machine
// watches the project folder and would lock whatever is written there.
function scratchRoot() {
  const candidates = [path.join(os.tmpdir(), 'createppt-build'), 'D:/Temp/opencode/createppt-build'];
  for (const candidate of candidates) {
    try {
      fs.mkdirSync(candidate, { recursive: true });
      return candidate;
    } catch (err) {
      console.log(`[build] 临时目录 ${candidate} 不可用：${err.code || err.message}`);
    }
  }
  throw new Error('找不到可用的临时构建目录');
}

function runBuilder(outputDir) {
  execFileSync('npx.cmd', ['electron-builder', '--win', '--x64', `--config.directories.output=${outputDir}`], {
    cwd: root,
    stdio: 'inherit',
    shell: true
  });
}

async function main() {
  fs.mkdirSync(distDir, { recursive: true });
  const scratch = scratchRoot();
  let built = null;

  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    const outputDir = path.join(scratch, `run-${Date.now()}`);
    fs.mkdirSync(outputDir, { recursive: true });
    try {
      console.log(`[build] 第 ${attempt} 次构建，输出到 ${outputDir}`);
      runBuilder(outputDir);
      built = outputDir;
      break;
    } catch (err) {
      const reason = String(err.message || err).split('\n')[0];
      console.log(`[build] 第 ${attempt} 次失败：${reason}`);
      try {
        fs.rmSync(outputDir, { recursive: true, force: true });
      } catch (cleanupErr) {
        console.log(`[build] 临时目录清理失败（被占用）：${cleanupErr.code}`);
      }
      if (attempt === ATTEMPTS) throw err;
      // A scanner lock is transient; a short wait is enough.
      await sleep(8000);
    }
  }

  if (!built) throw new Error('构建没有产出任何目录');

  for (const name of fs.readdirSync(built)) {
    const source = path.join(built, name);
    if (!fs.statSync(source).isFile()) continue;
    fs.copyFileSync(source, path.join(distDir, name));
    console.log(`[build] 已复制 ${name}`);
  }

  try {
    fs.rmSync(built, { recursive: true, force: true });
    console.log('[build] 临时构建目录已清理');
  } catch (err) {
    console.log(`[build] 临时构建目录保留（被占用）：${err.code}`);
  }

  const missing = ARTIFACTS.filter((name) => !fs.existsSync(path.join(distDir, name)));
  if (missing.length) throw new Error(`dist/ 里缺少产物：${missing.join(', ')}`);
  for (const name of ARTIFACTS) {
    const size = fs.statSync(path.join(distDir, name)).size;
    console.log(`[build] ${name}  ${(size / 1024 / 1024).toFixed(1)} MB`);
  }
}

main().catch((err) => {
  console.error('[build] 失败：', err.message || err);
  process.exit(1);
});
