import { describe, it, expect } from 'vitest';
import {
  THEMES,
  createCustomTheme,
  sanitizePaletteOptions,
  summarizeTheme,
  resolveTheme,
  colorUtils
} from '../src/main/themes.js';

describe('sanitizePaletteOptions', () => {
  it('normalises valid overrides and drops invalid values', () => {
    expect(sanitizePaletteOptions({
      primary: '#123456',
      secondary: '#abc123',
      bg: 'faf7f0',
      text: 'not-a-color',
      accent: '#2d6a9f',
      font: '  Aptos Display  ',
      numFont: 'bad;font'
    })).toEqual({
      secondary: 'ABC123',
      bg: 'FAF7F0',
      text: '',
      accent: '2D6A9F',
      font: 'Aptos Display',
      numFont: 'Aptos Display'
    });
  });

  it('returns empty overrides for missing or non-object input', () => {
    expect(sanitizePaletteOptions(null)).toEqual({
      secondary: '', bg: '', text: '', accent: '', font: '', numFont: ''
    });
    expect(sanitizePaletteOptions('primary')).toEqual({
      secondary: '', bg: '', text: '', accent: '', font: '', numFont: ''
    });
  });

  it('keeps Chinese font names but rejects markup characters', () => {
    expect(sanitizePaletteOptions({ font: '思源黑体 CN' }).font).toBe('思源黑体 CN');
    expect(sanitizePaletteOptions({ font: 'Arial"><script>' }).font).toBe('');
    expect(sanitizePaletteOptions({ font: 'x'.repeat(120) }).font).toHaveLength(60);
  });
});

describe('createCustomTheme with palette overrides', () => {
  it('applies valid secondary, accent, light background, text and font', () => {
    const theme = createCustomTheme('1E88E5', '品牌定制', {
      primary: '000000',
      secondary: '334455',
      accent: '00AA88',
      bg: 'FAF7F0',
      text: '111111',
      font: 'Arial',
      numFont: 'Georgia'
    });
    expect(theme.primary).toBe('1E88E5');
    expect(theme.secondary).toBe('334455');
    expect(theme.accent).toBe('00AA88');
    expect(theme.bg).toBe('FAF7F0');
    expect(theme.ink).toBe('111111');
    expect(theme.font).toBe('Arial');
    expect(theme.numFont).toBe('Georgia');
  });

  it('rejects dark backgrounds and low-contrast text to keep the editorial system', () => {
    const theme = createCustomTheme('1E88E5', '品牌定制', { bg: '101010', text: 'EEEEEE' });
    expect(theme.bg).not.toBe('101010');
    expect(theme.ink).not.toBe('EEEEEE');
    expect(colorUtils.contrastRatio(theme.ink, theme.bg) >= 7).toBe(true);
  });

  it('keeps contrast-safe derived tokens for every override combination', () => {
    const theme = createCustomTheme('C9A227', '品牌定制', {
      secondary: 'FFD54F', accent: 'FFF59D', bg: 'FFFEF0', text: '222222', font: 'Noto Sans SC'
    });
    expect(colorUtils.contrastRatio(theme.muted, theme.bg) >= 4.5).toBe(true);
    expect(colorUtils.contrastRatio(theme.primaryText, theme.bg) >= 3.0).toBe(true);
    expect(colorUtils.contrastRatio(theme.onPrimary, theme.primary) >= 3.5).toBe(true);
    expect(colorUtils.contrastRatio(theme.accentOnPrimary, theme.primary) >= 2.1).toBe(true);
    expect(colorUtils.contrastRatio(theme.accentOnLight, theme.surface) >= 2.4).toBe(true);
    expect(theme.font).toBe('Noto Sans SC');
    expect(theme.numFont).toBe('Noto Sans SC');
  });

  it('falls back to the derived palette when no options are passed', () => {
    const theme = createCustomTheme('#1e88e5');
    expect(theme.primary).toBe('1E88E5');
    expect(theme.secondary).not.toBe('');
    expect(theme.font).toBe('');
    expect(theme.numFont).toBe('');
  });
});

describe('resolveTheme and summarizeTheme', () => {
  it('resolves custom themes from the third argument palette', () => {
    const theme = resolveTheme('custom', '123456', { secondary: '445566', font: 'Arial' });
    expect(theme.primary).toBe('123456');
    expect(theme.secondary).toBe('445566');
    expect(theme.font).toBe('Arial');
    const fromOptions = resolveTheme('custom', '', { primary: '654321' });
    expect(fromOptions.primary).toBe('654321');
    expect(resolveTheme('custom', '', {})).toBe(THEMES.corporate);
    expect(resolveTheme('missing')).toBe(THEMES.corporate);
  });

  it('summarises font and custom flag for the renderer', () => {
    const summary = summarizeTheme(resolveTheme('custom', '123456', { font: 'Arial' }));
    expect(summary).toMatchObject({ id: 'custom', primary: '123456', font: 'Arial', isCustom: true });
    expect(summarizeTheme(THEMES.ocean)).toMatchObject({ id: 'ocean', font: '', isCustom: false });
  });

  it('derives a contrast-safe dark mode theme when mode is dark and keeps light mode default', () => {
    const light = resolveTheme('corporate');
    expect(light.isDark).toBeUndefined();
    expect(light.bg).toBe('FFFFFF');

    const dark = resolveTheme('corporate', '', null, 'dark');
    expect(dark.isDark).toBe(true);
    expect(colorUtils.luminance(dark.bg)).toBeLessThan(0.05);
    expect(dark.ink).toBe('F8FAFC');
    expect(colorUtils.contrastRatio(dark.muted, dark.bg)).toBeGreaterThanOrEqual(4.5);
    expect(colorUtils.contrastRatio(dark.primaryText, dark.bg)).toBeGreaterThanOrEqual(3.2);
  });
});
