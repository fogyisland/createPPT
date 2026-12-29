import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  DEFAULT_WINDOW,
  normalizeState,
  loadWindowState,
  saveWindowState,
  fitWindowState,
  captureWindowState
} from '../src/main/window-state.js';

const DISPLAY = { x: 0, y: 0, width: 1920, height: 1080 };
const SIDE_DISPLAY = { x: 1920, y: 0, width: 1920, height: 1080 };

describe('window state persistence', () => {
  it('round-trips bounds through the state file', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ppt-window-'));
    const file = path.join(dir, 'window-state.json');
    try {
      saveWindowState(file, { x: 120, y: 80, width: 1400, height: 900, isMaximized: true }, fs);
      expect(loadWindowState(file, fs)).toEqual({ x: 120, y: 80, width: 1400, height: 900, isMaximized: true });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('returns defaults for missing or corrupted files', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ppt-window-'));
    const file = path.join(dir, 'window-state.json');
    const originalWarn = console.warn;
    console.warn = () => {};
    try {
      expect(loadWindowState(file, fs)).toEqual({});
      fs.writeFileSync(file, '{not json', 'utf8');
      expect(loadWindowState(file, fs)).toEqual({});
      fs.writeFileSync(file, '[]', 'utf8');
      expect(loadWindowState(file, fs)).toEqual({});
    } finally {
      console.warn = originalWarn;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('drops non-numeric fields from stored state', () => {
    expect(normalizeState({ x: '10', y: null, width: 'abc', height: 700, isMaximized: 'yes' }))
      .toEqual({ x: 10, height: 700 });
    expect(normalizeState(null)).toEqual({});
  });
});

describe('fitWindowState', () => {
  it('uses defaults and centres the window when nothing is stored', () => {
    const fitted = fitWindowState({}, [DISPLAY], DEFAULT_WINDOW);
    expect(fitted).toEqual({
      width: 1240,
      height: 820,
      x: Math.round((1920 - 1240) / 2),
      y: Math.round((1080 - 820) / 2),
      isMaximized: false
    });
  });

  it('clamps oversized windows to the primary work area', () => {
    const fitted = fitWindowState({ width: 4000, height: 3000 }, [DISPLAY], DEFAULT_WINDOW);
    expect(fitted.width).toBe(1920);
    expect(fitted.height).toBe(1080);
  });

  it('keeps a valid position on a secondary display', () => {
    const fitted = fitWindowState({ x: 2200, y: 100, width: 1200, height: 800 }, [DISPLAY, SIDE_DISPLAY], DEFAULT_WINDOW);
    expect(fitted).toMatchObject({ x: 2200, y: 100, width: 1200, height: 800 });
  });

  it('re-centres a window left off-screen after a monitor is unplugged', () => {
    const fitted = fitWindowState({ x: 2600, y: 100, width: 1200, height: 800 }, [DISPLAY], DEFAULT_WINDOW);
    expect(fitted.x).toBe(Math.round((1920 - 1200) / 2));
    expect(fitted.y).toBe(Math.round((1080 - 800) / 2));
  });

  it('pulls a partially off-screen window back inside the work area', () => {
    const fitted = fitWindowState({ x: 1800, y: -200, width: 1200, height: 800 }, [DISPLAY], DEFAULT_WINDOW);
    expect(fitted.x).toBe(720);
    expect(fitted.y).toBe(0);
  });

  it('preserves the maximised flag', () => {
    expect(fitWindowState({ isMaximized: true }, [DISPLAY]).isMaximized).toBe(true);
  });
});

describe('captureWindowState', () => {
  it('prefers normal bounds so maximised windows restore to their real size', () => {
    const win = {
      getNormalBounds: () => ({ x: 40, y: 50, width: 1300, height: 860 }),
      getBounds: () => ({ x: 0, y: 0, width: 1920, height: 1080 }),
      isMaximized: () => true
    };
    expect(captureWindowState(win)).toEqual({ x: 40, y: 50, width: 1300, height: 860, isMaximized: true });
  });

  it('returns an empty state when bounds cannot be read', () => {
    const originalWarn = console.warn;
    console.warn = () => {};
    try {
      expect(captureWindowState({ getBounds: () => { throw new Error('gone'); } })).toEqual({});
      expect(captureWindowState(null)).toEqual({});
    } finally {
      console.warn = originalWarn;
    }
  });
});
