// Every bare require() in the main process must resolve to a dependency that
// package.json actually declares. A module that only works because npm hoisted
// a transitive dependency is a phantom dependency: it breaks the moment the
// package manager changes (pnpm's strict node_modules, yarn PnP) or the
// dependency tree is reshuffled.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

const declared = new Set([
  ...Object.keys(manifest.dependencies || {}),
  ...Object.keys(manifest.devDependencies || {})
]);

// Node's own modules are always available.
const BUILTIN = new Set([
  'assert', 'buffer', 'child_process', 'crypto', 'events', 'fs', 'http', 'https',
  'net', 'os', 'path', 'readline', 'stream', 'string_decoder', 'timers', 'tls',
  'url', 'util', 'v8', 'vm', 'worker_threads', 'zlib'
]);

function collectRequires(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'vendor' || entry.name === 'node_modules') continue;
      collectRequires(full, out);
    } else if (entry.name.endsWith('.js')) {
      out.push(full);
    }
  }
  return out;
}

function bareRequires(text) {
  const names = new Set();
  const pattern = /require\(\s*['"]([^'".][^'"]*)['"]\s*\)/g;
  let match = pattern.exec(text);
  while (match) {
    names.add(match[1]);
    match = pattern.exec(text);
  }
  return [...names];
}

// A require may name a subpath of a package ("@antv/infographic/ssr"), so
// the owning package is the longest declared name the specifier starts with.
function owningPackage(name) {
  let owner = null;
  for (const candidate of declared) {
    if (name !== candidate && !name.startsWith(`${candidate}/`)) continue;
    if (!owner || candidate.length > owner.length) owner = candidate;
  }
  return owner;
}

const mainSources = [
  ...collectRequires(path.join(root, 'src', 'main')),
  path.join(root, 'main.js'),
  path.join(root, 'preload.js')
];

describe('declared dependencies', () => {
  it('lists every bare module the main process requires', () => {
    const undeclared = [];
    for (const file of mainSources) {
      const text = fs.readFileSync(file, 'utf8');
      for (const name of bareRequires(text)) {
        if (BUILTIN.has(name) || name.startsWith('node:')) continue;
        if (!owningPackage(name)) {
          undeclared.push(`${path.relative(root, file)} requires '${name}'`);
        }
      }
    }
    expect(undeclared).toEqual([]);
  });

  it('resolves every declared dependency that the main process requires', () => {
    const used = new Set();
    for (const file of mainSources) {
      for (const name of bareRequires(fs.readFileSync(file, 'utf8'))) {
        if (BUILTIN.has(name) || name.startsWith('node:')) continue;
        used.add(name);
      }
    }
    for (const name of used) {
      const owner = owningPackage(name);
      expect(owner, `'${name}' has no declared package`).toBeTruthy();
      expect(() => require.resolve(name, { paths: [root] })).not.toThrow();
    }
  });

  it('keeps the zip writer dependency declared', () => {
    // PptxGenJS writes the PPTX and the transitions are injected afterwards,
    // so one of the main-process modules needs a zip writer. If jszip were
    // only a transitive dependency it would disappear with a package manager
    // change and every PPT export would fail.
    expect(manifest.dependencies).toHaveProperty('jszip');
    const mainDir = path.join(root, 'src', 'main');
    const writers = fs.readdirSync(mainDir)
      .filter((name) => name.endsWith('.js'))
      .filter((name) => /require\(['"]jszip['"]\)/.test(fs.readFileSync(path.join(mainDir, name), 'utf8')));
    expect(writers.length).toBeGreaterThan(0);
  });
});
