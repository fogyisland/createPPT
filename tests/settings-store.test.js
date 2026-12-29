import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createSettings, createFileStore, defaultSettings } from '../src/main/settings-store.js';

function newStore() {
  const data = {};
  const s = createSettings({
    get: (k) => data[k],
    set: (k, v) => { data[k] = v; }
  });
  return { s, data };
}

function newStoreWithSafeStorage(safeStorage) {
  const data = {};
  const s = createSettings({
    get: (k) => data[k],
    set: (k, v) => { data[k] = v; }
  }, safeStorage);
  return { s, data };
}

const fakeSafeStorage = {
  isEncryptionAvailable: () => true,
  encryptString: (s) => Buffer.from(`enc:${s}`, 'utf8'),
  decryptString: (b) => b.toString('utf8').replace(/^enc:/, '')
};

describe('settings-store (createSettings DI)', () => {
  it('get returns the default when nothing stored', () => {
    const { s } = newStore();
    expect(s.get('temperature')).toBe(0.7);
    expect(s.get('apiKey')).toBe('');
    expect(s.get('customThemePrimary')).toBe('');
  });

  it('get returns stored value when present', () => {
    const { s, data } = newStore();
    data.temperature = 0.42;
    expect(s.get('temperature')).toBe(0.42);
  });

  it('get(apiKey) decrypts via safeStorage', () => {
    const { s, data } = newStoreWithSafeStorage(fakeSafeStorage);
    data.__encryptedApiKey = { encrypted: Buffer.from('enc:my-secret', 'utf8').toString('base64') };
    expect(s.get('apiKey')).toBe('my-secret');
  });

  it('set stores non-secret directly', () => {
    const { s, data } = newStore();
    s.set('temperature', 0.9);
    expect(data.temperature).toBe(0.9);
    expect(data.__encryptedApiKey).toBeUndefined();
  });

  it('set(apiKey) encrypts via safeStorage', () => {
    const { s, data } = newStoreWithSafeStorage(fakeSafeStorage);
    s.set('apiKey', 'sk-abc');
    expect(data.__encryptedApiKey).toEqual({ encrypted: expect.any(String) });
    expect(s.getApiKey()).toBe('sk-abc');
  });

  it('getAll decrypts apiKey and returns all defaults', () => {
    const { s, data } = newStoreWithSafeStorage(fakeSafeStorage);
    data.__encryptedApiKey = { encrypted: Buffer.from('enc:secret-1', 'utf8').toString('base64') };
    data.temperature = 0.5;

    const all = s.getAll();
    expect(all.apiKey).toBe('secret-1');
    expect(all.temperature).toBe(0.5);
    expect(all.modelName).toBe(defaultSettings.modelName);
    expect(all.maxTokens).toBe(defaultSettings.maxTokens);
    expect(Object.keys(all).sort()).toEqual(Object.keys(defaultSettings).sort());
  });

  it('getAll returns empty string for apiKey when nothing stored', () => {
    const { s } = newStore();
    expect(s.getAll().apiKey).toBe('');
  });

  it('setMany ignores unknown fields', () => {
    const { s, data } = newStore();
    const result = s.setMany({ evilField: 'x', temperature: 0.3 });
    expect(result.success).toBe(true);
    expect(data.evilField).toBeUndefined();
    expect(data.temperature).toBe(0.3);
  });

  it('setMany encrypts apiKey and stores others directly', () => {
    const { s, data } = newStoreWithSafeStorage(fakeSafeStorage);
    s.setMany({ apiKey: 'k1', modelName: 'm1', maxTokens: 2000 });
    expect(data.__encryptedApiKey).toBeDefined();
    expect(data.modelName).toBe('m1');
    expect(data.maxTokens).toBe(2000);
  });

  it('getApiKey returns empty string when nothing stored', () => {
    const { s } = newStore();
    expect(s.getApiKey()).toBe('');
  });

  it('getApiKey handles decrypt failure gracefully', () => {
    const brokenSafeStorage = {
      isEncryptionAvailable: () => true,
      encryptString: (s) => Buffer.from(`enc:${s}`, 'utf8'),
      decryptString: () => { throw new Error('bad'); }
    };
    const { s, data } = newStoreWithSafeStorage(brokenSafeStorage);
    data.__encryptedApiKey = { encrypted: 'broken' };

    const original = console.error;
    console.error = () => {};
    try {
      expect(s.getApiKey()).toBe('');
    } finally {
      console.error = original;
    }
  });

  it('defaultSettings has all expected fields', () => {
    const keys = ['apiEndpoint', 'modelName', 'apiKey', 'temperature', 'maxTokens', 'reasoningEffort',
                  'outputPath', 'imageApiEndpoint', 'imageApiKey', 'imageModel',
                  'imageConfigMode', 'imageProvider', 'customThemePrimary', 'customThemePalette',
                  'contentDirection', 'outputLanguage', 'templateId'];
    for (const k of keys) expect(k in defaultSettings).toBe(true);
    expect(defaultSettings.imageConfigMode).toBe('shared');
    expect(defaultSettings.imageProvider).toBe('local');
    expect(defaultSettings.customThemePrimary).toBe('');
    expect(defaultSettings.contentDirection).toBe('auto');
    expect(defaultSettings.outputLanguage).toBe('auto');
    expect(defaultSettings.templateId).toBe('');
    expect(defaultSettings.customThemePalette).toEqual({});
    expect(defaultSettings.reasoningEffort).toBe('none');
  });

  it('persists output language, template and custom palette round-trip', () => {
    const { s } = newStore();
    expect(s.get('outputLanguage')).toBe('auto');
    s.set('outputLanguage', 'en');
    s.set('templateId', 'pitch');
    s.set('customThemePalette', { secondary: '334455', font: 'Arial' });
    expect(s.get('outputLanguage')).toBe('en');
    expect(s.get('templateId')).toBe('pitch');
    expect(s.get('customThemePalette')).toEqual({ secondary: '334455', font: 'Arial' });
    const defaults = s.get('customThemePalette');
    defaults.secondary = 'mutated';
    expect(s.get('customThemePalette').secondary).toBe('334455');
  });

  it('persists the chosen content direction round-trip', () => {
    const { s } = newStore();
    expect(s.get('contentDirection')).toBe('auto');
    s.set('contentDirection', 'pitch');
    expect(s.get('contentDirection')).toBe('pitch');
  });

  it('persists imageProvider and customThemePrimary round-trip', () => {
    const { s } = newStore();
    expect(s.get('imageProvider')).toBe('local');
    s.set('imageProvider', 'cloud');
    s.set('customThemePrimary', '1E88E5');
    expect(s.get('imageProvider')).toBe('cloud');
    expect(s.get('customThemePrimary')).toBe('1E88E5');
  });

  it('infers imageConfigMode from legacy saved image fields', () => {
    const fresh = newStore();
    expect(fresh.s.get('imageConfigMode')).toBe('shared');
    fresh.data.imageApiEndpoint = 'https://legacy/v1';
    expect(fresh.s.get('imageConfigMode')).toBe('independent');
    fresh.data.imageConfigMode = 'shared';
    expect(fresh.s.get('imageConfigMode')).toBe('shared');
  });

  it('set(imageApiKey) encrypts under its own field and get(imageApiKey) decrypts', () => {
    const { s, data } = newStoreWithSafeStorage(fakeSafeStorage);
    s.set('imageApiKey', 'img-secret');
    expect(data.__encryptedImageApiKey).toEqual({ encrypted: expect.any(String) });
    expect(data.__encryptedApiKey).toBeUndefined();
    expect(s.get('imageApiKey')).toBe('img-secret');
  });

  it('getAll includes imageApiKey and imageConfigMode', () => {
    const { s, data } = newStoreWithSafeStorage(fakeSafeStorage);
    data.__encryptedImageApiKey = { encrypted: Buffer.from('enc:img-secret', 'utf8').toString('base64') };
    const all = s.getAll();
    expect(all.imageApiKey).toBe('img-secret');
    expect(all.imageConfigMode).toBe('shared');
  });

  it('falls back to plaintext when safeStorage is unavailable', () => {
    const { s, data } = newStoreWithSafeStorage(null);
    s.set('apiKey', 'plaintext-key');
    expect(data.__encryptedApiKey).toEqual({ plaintext: true, value: 'plaintext-key' });
    expect(s.get('apiKey')).toBe('plaintext-key');
  });

  it('falls back to plaintext when safeStorage reports encryption unavailable', () => {
    const ss = {
      isEncryptionAvailable: () => false,
      encryptString: () => Buffer.from(''),
      decryptString: () => ''
    };
    const { s, data } = newStoreWithSafeStorage(ss);
    s.set('apiKey', 'plaintext-key');
    expect(data.__encryptedApiKey).toEqual({ plaintext: true, value: 'plaintext-key' });
    expect(s.get('apiKey')).toBe('plaintext-key');
  });

  describe('createFileStore', () => {
    it('persists values to disk and reloads them in a new instance', () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ppt-settings-'));
      const filePath = path.join(dir, 'settings.json');
      try {
        const first = createFileStore(filePath);
        first.set('temperature', 0.2);
        first.set('__encryptedApiKey', { encrypted: 'abc' });

        const second = createFileStore(filePath);
        expect(second.get('temperature')).toBe(0.2);
        expect(second.get('__encryptedApiKey')).toEqual({ encrypted: 'abc' });
        expect(second.get('missing')).toBeUndefined();
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    });

    it('starts empty when the JSON file is corrupted', () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ppt-settings-'));
      const filePath = path.join(dir, 'settings.json');
      fs.writeFileSync(filePath, '{ not valid json', 'utf8');
      const originalError = console.error;
      console.error = () => {};
      try {
        const store = createFileStore(filePath);
        expect(store.get('temperature')).toBeUndefined();
      } finally {
        console.error = originalError;
        fs.rmSync(dir, { recursive: true, force: true });
      }
    });
  });
});