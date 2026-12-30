// Regression tests for the prototype-chain and validation hardening: a model
// or renderer must never be able to reach Object.prototype through a lookup
// table, and a malformed payload must never be persisted or sent to the API.
import { describe, it, expect } from 'vitest';
import {
  KIND_IDS,
  normalizeDiagramSpec,
  resolveDiagram
} from '../src/main/diagram-engine.js';
import { THEMES, resolveTheme } from '../src/main/themes.js';
import { createSettings, validateSetting, defaultSettings } from '../src/main/settings-store.js';
import { headerBottom } from '../src/main/slide-kit.js';
import { normalizeFileUrl, isSameFileUrl, fileUrlOf } from '../src/main/url-guard.js';

function newStore() {
  const data = {};
  const s = createSettings({
    get: (k) => data[k],
    set: (k, v) => { data[k] = v; },
    setMany: (patch) => { Object.assign(data, patch); }
  });
  return { s, data };
}

describe('prototype-chain lookups', () => {
  it('rejects a diagram kind that resolves to Object.prototype', () => {
    for (const kind of ['constructor', 'toString', 'valueOf', '__proto__', 'hasOwnProperty']) {
      expect(normalizeDiagramSpec({ kind })).toBeNull();
    }
  });

  it('keeps every documented diagram kind working', () => {
    for (const kind of KIND_IDS) {
      const extra = kind === 'mermaid'
        ? { code: 'flowchart LR\nA-->B' }
        : (kind === 'vega'
          ? { spec: { mark: 'bar', data: { values: [{ a: 1, b: 2 }] } } }
          : { syntax: 'infographic chart-wordcloud\ndata\n  title x' });
      const spec = normalizeDiagramSpec({ kind, nodes: [{ title: 'a', body: 'b' }], ...extra });
      expect(spec).not.toBeNull();
      expect(spec.kind).toBe(kind);
    }
  });

  it('does not crash resolveDiagram on a hostile kind', () => {
    const page = { title: 'x', summary: 'y', diagram: { kind: 'constructor' } };
    expect(() => resolveDiagram(page, ['a'])).not.toThrow();
    expect(resolveDiagram(page, ['a'])).toBeNull();
  });

  it('falls back to the corporate theme for an unknown theme id', () => {
    const theme = resolveTheme('constructor');
    expect(theme).toEqual(resolveTheme('corporate'));
    expect(theme.primary).toBe(resolveTheme('corporate').primary);
  });

  it('still resolves every documented theme', () => {
    for (const id of Object.keys(THEMES)) {
      expect(resolveTheme(id).primary).toBe(THEMES[id].primary);
    }
  });
});

describe('settings validation', () => {
  it('drops inherited keys that are not real settings', () => {
    const { s, data } = newStore();
    const result = s.setMany(JSON.parse('{"__proto__":{"polluted":true},"constructor":1,"apiKey":"sk-1"}'));
    expect(result.rejected).toEqual(expect.arrayContaining(['__proto__', 'constructor']));
    // The API key is stored under its encrypted alias, never in the clear.
    expect(data.__encryptedApiKey).toBeDefined();
    expect(data.apiKey).toBeUndefined();
    expect({}.polluted).toBeUndefined();
    expect(Object.prototype.polluted).toBeUndefined();
  });

  it('rejects out-of-range and wrong-typed values', () => {
    const { s, data } = newStore();
    s.setMany({ maxTokens: 'abc', temperature: 5, themeMode: 'neon', aiDynamicSvg: 'yes' });
    expect(data.maxTokens).toBeUndefined();
    expect(data.temperature).toBeUndefined();
    expect(data.themeMode).toBeUndefined();
    expect(data.aiDynamicSvg).toBeUndefined();
  });

  it('accepts values inside the documented range', () => {
    const { s, data } = newStore();
    s.setMany({ maxTokens: 12000, temperature: 0.7, themeMode: 'dark', aiDynamicSvg: true, reasoningEffort: 'default' });
    expect(data.maxTokens).toBe(12000);
    expect(data.temperature).toBe(0.7);
    expect(data.themeMode).toBe('dark');
    expect(data.aiDynamicSvg).toBe(true);
    expect(data.reasoningEffort).toBe('default');
  });

  it('caps maxTokens at the documented ceiling', () => {
    const { s, data } = newStore();
    s.setMany({ maxTokens: 1000000 });
    expect(data.maxTokens).toBeUndefined();
    expect(validateSetting('maxTokens', 32000)).toBe(32000);
    expect(validateSetting('maxTokens', 32001)).toBeUndefined();
  });

  it('keeps every default setting reachable through validation', () => {
    for (const key of Object.keys(defaultSettings)) {
      expect(validateSetting(key, defaultSettings[key])).not.toBeUndefined();
    }
  });

  it('reports which keys were rejected', () => {
    const { s } = newStore();
    const result = s.setMany({ maxTokens: 999999999 });
    expect(result.success).toBe(true);
    expect(result.rejected).toContain('maxTokens');
    expect(result.saved).toBe(0);
  });
});

describe('header bottom is a single source of truth', () => {
  it('matches the value the header actually occupies', () => {
    expect(headerBottom({ hasSummary: false })).toBe(1.72);
    expect(headerBottom({ hasSummary: true })).toBeCloseTo(2.0, 5);
  });

  it('grows for a narrow column that needs a two-line title', () => {
    const wide = headerBottom({ width: 8.6, hasSummary: true });
    const narrow = headerBottom({ width: 4.26, hasSummary: true });
    expect(narrow).toBeGreaterThan(wide);
    expect(narrow).toBeCloseTo(2.2, 5);
  });
});

describe('file url guard', () => {
  it('normalises Windows separators and casing', () => {
    expect(normalizeFileUrl('file:///C:/App/src/index.html')).toBe('file:///c:/app/src/index.html');
    expect(normalizeFileUrl('file:\\C:\\App\\src\\index.html')).toBe('file:///c:/app/src/index.html');
    expect(normalizeFileUrl('file:/C:/App/src/index.html')).toBe('file:///c:/app/src/index.html');
  });

  it('matches a URL against the file it was loaded from', () => {
    const target = fileUrlOf('C:/App/src/index.html');
    expect(target).toBe('file:///c:/app/src/index.html');
    expect(isSameFileUrl(target, 'C:/App/src/index.html')).toBe(true);
    expect(isSameFileUrl('file:///C:/other/index.html', 'C:/App/src/index.html')).toBe(false);
    expect(isSameFileUrl('', 'C:/App/src/index.html')).toBe(false);
  });

  it('ignores query strings and fragments', () => {
    expect(isSameFileUrl('file:///C:/App/src/index.html?v=2', 'C:/App/src/index.html')).toBe(true);
    expect(isSameFileUrl('file:///C:/App/src/index.html#top', 'C:/App/src/index.html')).toBe(true);
  });
});
