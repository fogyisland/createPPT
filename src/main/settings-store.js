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
  contentDirection: 'auto',
  outputLanguage: 'auto',
  templateId: ''
};

// Secret fields are stored as ciphertext under separate keys (so raw ciphertext
// is never exposed to the renderer). Both keys are encrypted the same way.
const ENCRYPTED_KEY_FIELDS = {
  apiKey: '__encryptedApiKey',
  imageApiKey: '__encryptedImageApiKey'
};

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
      console.error('Failed to decrypt API key:', err);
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
    const encryptedField = ENCRYPTED_KEY_FIELDS[key];
    if (encryptedField) store.set(encryptedField, encryptApiKey(value, safeStorage));
    else store.set(key, value);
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
    setMany: (values) => {
      Object.keys(values).forEach((key) => {
        if (key in defaultSettings) set(key, values[key]);
      });
      return { success: true };
    }
  };
}

// File-backed store: a tiny JSON document in Electron's userData directory.
// Replaces electron-store@11 (ESM-only, requires Node >= 20) which cannot be
// loaded by Electron 28's Node 18 runtime.
function loadStoreData(filePath) {
  try {
    if (!fs.existsSync(filePath)) return {};
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch (err) {
    console.error(`Failed to read settings file ${filePath}, starting empty:`, err);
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
    }
  };
}

function createMemoryStore() {
  const data = {};
  return {
    get: (key) => data[key],
    set: (key, value) => { data[key] = value; }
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
    console.error('File store unavailable, falling back to in-memory settings:', err);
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
    set: (key, value) => resolve().set(key, value)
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
          console.error('safeStorage availability check failed:', err);
          return false;
        }
      },
      encryptString: (value) => ss.encryptString(value),
      decryptString: (value) => ss.decryptString(value)
    };
  } catch (err) {
    console.error('safeStorage unavailable:', err);
    return null;
  }
}

const settings = createSettings(createLazyStore(), loadSafeStorage());

module.exports = {
  defaultSettings,
  settings,
  createSettings,
  createFileStore
};