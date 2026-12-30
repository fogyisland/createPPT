const { log } = require('./log');
const fs = require('fs');
const path = require('path');

const STORE_FILE_NAME = 'settings.json';

const defaultSettings = {
  apiEndpoint: 'https://api.minimax.chat/v1/text/chatcompletion_v2',
  modelName: 'MiniMax-Text-01',
  apiKey: '',
  temperature: 0.7,
  maxTokens: 4000,
  reasoningEffort: 'none',
  outputPath: './output',
  imageApiEndpoint: 'https://api.minimax.chat/v1/image_generation',
  imageApiKey: '',
  imageModel: '',
  imageConfigMode: 'shared',
  imageProvider: 'local',
  aiDynamicSvg: false,
  localVisualStyle: 'auto',
  customThemePrimary: '',
  customThemePalette: {},
  themeMode: 'light',
  diagramStyle: 'clean',
  contentDirection: 'auto',
  contentDensity: 'standard',
  slideTransition: 'morph',
  outputLanguage: 'auto',
  templateId: ''
};

// Secret fields are stored as ciphertext under separate keys (so raw ciphertext
// is never exposed to the renderer). Both keys are encrypted the same way.
const ENCRYPTED_KEY_FIELDS = {
  apiKey: '__encryptedApiKey',
  imageApiKey: '__encryptedImageApiKey'
};

// Per-key validation for everything the renderer may write back. Values that
// fail their rule are dropped instead of being persisted, so a malformed
// payload can never poison the settings file (or the API request built from
// it). "enum" lists mirror the <select> options in src/index.html.
const SETTINGS_RULES = {
  apiEndpoint: { type: 'string', maxLength: 500 },
  modelName: { type: 'string', maxLength: 200 },
  apiKey: { type: 'string', maxLength: 500 },
  temperature: { type: 'number', min: 0, max: 1 },
  maxTokens: { type: 'number', min: 1000, max: 32000, integer: true },
  reasoningEffort: { type: 'enum', values: ['none', 'minimal', 'low', 'medium', 'high', 'default'] },
  outputPath: { type: 'string', maxLength: 1024 },
  imageApiEndpoint: { type: 'string', maxLength: 500 },
  imageApiKey: { type: 'string', maxLength: 500 },
  imageModel: { type: 'string', maxLength: 200 },
  imageConfigMode: { type: 'enum', values: ['shared', 'independent'] },
  imageProvider: { type: 'enum', values: ['local', 'cloud'] },
  aiDynamicSvg: { type: 'boolean' },
  localVisualStyle: { type: 'string', maxLength: 200 },
  customThemePrimary: { type: 'string', maxLength: 32 },
  customThemePalette: { type: 'object' },
  themeMode: { type: 'enum', values: ['light', 'dark'] },
  diagramStyle: { type: 'enum', values: ['clean', 'sketch'] },
  contentDirection: {
    type: 'enum',
    values: ['auto', 'executive', 'review', 'training', 'pitch', 'launch', 'academic', 'proposal', 'marketing']
  },
  contentDensity: { type: 'enum', values: ['concise', 'standard', 'text-heavy'] },
  slideTransition: {
    type: 'enum',
    values: ['none', 'fade', 'push', 'wipe', 'cut', 'dissolve', 'split', 'zoom', 'circle', 'diamond', 'plus', 'wedge', 'newsflash', 'morph']
  },
  outputLanguage: { type: 'enum', values: ['auto', 'zh', 'en'] },
  templateId: { type: 'string', maxLength: 60 }
};

// Returns the validated value, or undefined when the payload is not allowed.
function validateSetting(key, value) {
  const rule = SETTINGS_RULES[key];
  if (!rule) return undefined;
  if (rule.type === 'string') {
    if (typeof value !== 'string') return undefined;
    if (value.length > rule.maxLength) return undefined;
    return value;
  }
  if (rule.type === 'number') {
    if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
    if (rule.integer && !Number.isInteger(value)) return undefined;
    if (value < rule.min || value > rule.max) return undefined;
    return value;
  }
  if (rule.type === 'boolean') {
    return typeof value === 'boolean' ? value : undefined;
  }
  if (rule.type === 'enum') {
    return rule.values.includes(value) ? value : undefined;
  }
  if (rule.type === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
    return value;
  }
  return undefined;
}

// Users upgrading from the single-mode version already had independent image
// settings saved; keep them on that mode. Fresh installs start shared.
function inferLegacyImageMode(store) {
  const hasStoredImageFields = store.get('imageApiEndpoint') !== undefined
    || store.get('imageModel') !== undefined;
  return hasStoredImageFields ? 'independent' : 'shared';
}

function encryptApiKey(value, safeStorage) {
  if (!value) return null;
  if (!safeStorage || !safeStorage.isEncryptionAvailable()) {
    return { plaintext: true, value };
  }
  return { encrypted: safeStorage.encryptString(value).toString('base64') };
}

function decryptApiKey(record, safeStorage) {
  if (!record) return '';
  if (record.plaintext) return record.value;
  if (record.encrypted) {
    try {
      return safeStorage.decryptString(Buffer.from(record.encrypted, 'base64'));
    } catch (err) {
      log.error('Failed to decrypt API key:', err);
      return '';
    }
  }
  return '';
}

// Dependency-injected factory. Pass any object with `get(key)` and
// `set(key, value)` methods (typically an electron-store instance, or a
// mock in tests). safeStorage is also injectable so tests don't need to
// stub the electron module.
function createSettings(store, safeStorage = null) {
  const get = (key) => {
    const encryptedField = ENCRYPTED_KEY_FIELDS[key];
    if (encryptedField) return decryptApiKey(store.get(encryptedField), safeStorage);
    if (key === 'imageConfigMode') {
      const stored = store.get('imageConfigMode');
      if (stored === 'shared' || stored === 'independent') return stored;
      return inferLegacyImageMode(store);
    }
    const v = store.get(key);
    if (v !== undefined) return v && typeof v === 'object' ? { ...v } : v;
    const fallback = defaultSettings[key];
    return fallback && typeof fallback === 'object' ? { ...fallback } : fallback;
  };
  const set = (key, value) => {
    const validated = validateSetting(key, value);
    if (validated === undefined) return false;
    const encryptedField = ENCRYPTED_KEY_FIELDS[key];
    if (encryptedField) store.set(encryptedField, encryptApiKey(validated, safeStorage));
    else store.set(key, validated);
    return true;
  };

  return {
    defaultSettings,
    get,
    set,
    getApiKey: () => decryptApiKey(store.get(ENCRYPTED_KEY_FIELDS.apiKey), safeStorage),
    getAll: () => Object.keys(defaultSettings).reduce((acc, key) => {
      acc[key] = get(key);
      return acc;
    }, {}),
    // Writes the whole patch in one pass: the file-backed store persists on
    // every set(), so a per-key loop would rewrite the whole document N times.
    setMany: (values) => {
      const patch = {};
      const rejected = [];
      Object.keys(values || {}).forEach((key) => {
        // `in` would also accept inherited keys such as "constructor" and
        // "__proto__", which must never reach the settings document.
        if (!Object.hasOwn(defaultSettings, key)) {
          rejected.push(key);
          return;
        }
        const validated = validateSetting(key, values[key]);
        if (validated === undefined) {
          rejected.push(key);
          return;
        }
        const encryptedField = ENCRYPTED_KEY_FIELDS[key];
        patch[encryptedField || key] = encryptedField
          ? encryptApiKey(validated, safeStorage)
          : validated;
      });
      const keys = Object.keys(patch);
      if (keys.length) {
        if (typeof store.setMany === 'function') store.setMany(patch);
        else keys.forEach((key) => store.set(key, patch[key]));
      }
      return { success: true, saved: keys.length, rejected };
    }
  };
}

// File-backed store: a tiny JSON document in Electron's userData directory.
// Replaces electron-store@11 (ESM-only, requires Node >= 20) which cannot be
// loaded by Electron 28's Node 18 runtime.
// Keys that must never survive a load: JSON.parse turns "__proto__" into an
// own property, so a hand-edited or tampered settings file could otherwise
// carry prototype-polluting keys back into the live document.
const FORBIDDEN_STORE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function loadStoreData(filePath) {
  try {
    if (!fs.existsSync(filePath)) return {};
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean = {};
    for (const key of Object.keys(parsed)) {
      if (FORBIDDEN_STORE_KEYS.has(key)) continue;
      clean[key] = parsed[key];
    }
    return clean;
  } catch (err) {
    log.error(`Failed to read settings file ${filePath}, starting empty:`, err);
    return {};
  }
}

function persistStoreData(filePath, data) {
  const tempPath = `${filePath}.tmp`;
  try {
    fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tempPath, filePath);
  } catch (err) {
    throw new Error(`Failed to persist settings to ${filePath}: ${err.message}`, { cause: err });
  }
}

function createFileStore(filePath) {
  const data = loadStoreData(filePath);
  return {
    get: (key) => data[key],
    set: (key, value) => {
      data[key] = value;
      persistStoreData(filePath, data);
    },
    setMany: (patch) => {
      Object.assign(data, patch);
      persistStoreData(filePath, data);
    }
  };
}

function createMemoryStore() {
  const data = {};
  return {
    get: (key) => data[key],
    set: (key, value) => { data[key] = value; },
    setMany: (patch) => { Object.assign(data, patch); }
  };
}

function getStoreFilePath() {
  const { app } = require('electron');
  const dir = app.getPath('userData');
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, STORE_FILE_NAME);
}

function createDefaultStore() {
  try {
    return createFileStore(getStoreFilePath());
  } catch (err) {
    log.error('File store unavailable, falling back to in-memory settings:', err);
    return createMemoryStore();
  }
}

// The settings singleton is built at module load time (before app ready), so
// the real store and safeStorage are resolved lazily on first use.
function createLazyStore() {
  let store = null;
  const resolve = () => {
    if (!store) store = createDefaultStore();
    return store;
  };
  return {
    get: (key) => resolve().get(key),
    set: (key, value) => resolve().set(key, value),
    setMany: (patch) => {
      const target = resolve();
      if (typeof target.setMany === 'function') return target.setMany(patch);
      Object.keys(patch).forEach((key) => target.set(key, patch[key]));
      return undefined;
    }
  };
}

function loadSafeStorage() {
  try {
    const electron = require('electron');
    const ss = electron && electron.safeStorage;
    if (!ss) return null;
    return {
      isEncryptionAvailable: () => {
        try {
          return Boolean(ss.isEncryptionAvailable());
        } catch (err) {
          log.error('safeStorage availability check failed:', err);
          return false;
        }
      },
      encryptString: (value) => ss.encryptString(value),
      decryptString: (value) => ss.decryptString(value)
    };
  } catch (err) {
    log.error('safeStorage unavailable:', err);
    return null;
  }
}

const settings = createSettings(createLazyStore(), loadSafeStorage());

module.exports = {
  defaultSettings,
  settings,
  createSettings,
  createFileStore,
  validateSetting,
};