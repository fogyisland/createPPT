import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  DEFAULT_DIRECTION_ID,
  DIRECTIONS,
  getDirection,
  describeDirection,
  directionLine
} from '../src/main/content-directions.js';

const srcDir = path.join(process.cwd(), 'src');

describe('content directions', () => {
  it('exposes a stable, unique direction catalogue with auto as the default', () => {
    const ids = DIRECTIONS.map((direction) => direction.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids[0]).toBe(DEFAULT_DIRECTION_ID);
    DIRECTIONS.forEach((direction) => {
      expect(direction.label.length).toBeGreaterThan(1);
      expect(direction.audience.length).toBeGreaterThan(3);
      expect(direction.goal.length).toBeGreaterThan(3);
      expect(direction.tone.length).toBeGreaterThan(3);
      expect(direction.structure.length).toBeGreaterThan(3);
      expect(direction.evidence.length).toBeGreaterThan(3);
      expect(direction.avoid.length).toBeGreaterThan(3);
    });
  });

  it('falls back to auto for unknown or empty direction ids', () => {
    expect(getDirection('nope').id).toBe('auto');
    expect(getDirection('').id).toBe('auto');
    expect(getDirection(undefined).id).toBe('auto');
    expect(getDirection('pitch').label).toBe('商业路演');
  });

  it('describes all seven prompt dimensions for the model', () => {
    const text = describeDirection('academic');
    ['方向：学术答辩', '目标受众：', '核心目的：', '语气风格：', '叙事结构：', '证据偏好：', '需要避免：']
      .forEach((token) => expect(text).toContain(token));
    expect(describeDirection('auto')).toContain('先根据主题判断最合适的场景');
  });

  it('renders a compact direction line for repair and revision prompts', () => {
    expect(directionLine('executive')).toContain('经营决策汇报');
    expect(directionLine('executive')).toContain('公司决策层');
    expect(directionLine('auto')).toContain('保持原页面的场景与语气');
    expect(directionLine('unknown')).toContain('自动判断');
  });

  it('keeps the select options in index.html in sync with the catalogue', () => {
    const html = fs.readFileSync(path.join(srcDir, 'index.html'), 'utf8');
    const match = html.match(/<select id="directionSelect"[\s\S]*?<\/select>/);
    expect(match).not.toBeNull();
    const options = Array.from(match[0].matchAll(/<option value="([^"]+)"/g)).map((m) => m[1]);
    expect(options).toEqual(DIRECTIONS.map((direction) => direction.id));
  });

  it('keeps the hint labels in the renderer in sync with the catalogue', () => {
    // The renderer is split into several classic scripts, so the constant can
    // live in any of them.
    const renderer = fs.readdirSync(srcDir)
      .filter((name) => /^renderer.*\.js$/.test(name))
      .map((name) => fs.readFileSync(path.join(srcDir, name), 'utf8'))
      .join('\n');
    const match = renderer.match(/const DIRECTION_HINTS = \{([\s\S]*?)\};/);
    expect(match).not.toBeNull();
    const keys = Array.from(match[1].matchAll(/^\s{2}(\w+):/gm)).map((m) => m[1]);
    expect(keys).toEqual(DIRECTIONS.map((direction) => direction.id));
    DIRECTIONS.forEach((direction) => {
      expect(match[1]).toContain(`${direction.id}: '${direction.hint}'`);
    });
  });
});
