// The Vega long tail: the spec has to compile, take the deck's theme and
// reach the preview.
import { describe, it, expect } from 'vitest';
import { renderVegaSvg, getCachedVegaSvg } from '../src/main/vega-adapter.js';
import { resolveTheme } from '../src/main/themes.js';
import { normalizeDiagramSpec, resolveDiagram } from '../src/main/diagram-engine.js';

const theme = resolveTheme('corporate');

const SPEC = {
  mark: 'bar',
  data: { values: [
    { region: '华东', revenue: 28 },
    { region: '华北', revenue: 22 }
  ] },
  encoding: {
    x: { field: 'region', type: 'nominal' },
    y: { field: 'revenue', type: 'quantitative' }
  }
};

describe('vega adapter', () => {
  it('compiles a spec to an SVG with the labels and the theme colour', async () => {
    const svg = await renderVegaSvg(SPEC, theme);
    expect(svg).toContain('<svg');
    expect(svg).toContain('华东');
    expect(svg.toLowerCase()).toContain('0288d1');
  });

  it('caches the compiled chart', async () => {
    const first = await renderVegaSvg(SPEC, theme);
    const second = await renderVegaSvg(SPEC, theme);
    expect(second).toBe(first);
    expect(getCachedVegaSvg(SPEC, theme)).toBe(first);
  });

  it('rejects a spec the compiler cannot read', async () => {
    await expect(renderVegaSvg({ mark: 'not-a-real-mark', data: { values: [] } }, theme)).rejects.toThrow();
  });

  it('accepts a mark given as a string, an object or a list', () => {
    expect(normalizeDiagramSpec({ kind: 'vega', spec: { mark: 'bar' } })).not.toBeNull();
    expect(normalizeDiagramSpec({ kind: 'vega', spec: { mark: { type: 'bar' } } })).not.toBeNull();
    expect(normalizeDiagramSpec({ kind: 'vega', spec: { mark: [{ type: 'bar' }] } })).not.toBeNull();
    expect(normalizeDiagramSpec({ kind: 'vega', spec: { data: { values: [] } } })).toBeNull();
    expect(normalizeDiagramSpec({ kind: 'vega', spec: 'not json' })).toBeNull();
  });

  it('reads a spec that arrived as a JSON string', () => {
    const spec = normalizeDiagramSpec({ kind: 'vega', spec: JSON.stringify({ mark: 'bar' }) });
    expect(spec).not.toBeNull();
    expect(spec.kind).toBe('vega');
    expect(spec.spec.mark).toBe('bar');
  });

  it('resolves the vega diagram from the outline', () => {
    const resolved = resolveDiagram({ diagram: { kind: 'vega', spec: SPEC } }, ['要点']);
    expect(resolved.kind).toBe('vega');
    expect(resolved.spec.mark).toBe('bar');
  });
});
