// Local draft persistence: one JSON file under Electron's userData directory.
// Writes are atomic (temp file + rename) and size-capped so a huge deck with
// embedded data-URL illustrations can never fill the disk or block startup.
const fs = require('fs');
const path = require('path');

const DEFAULT_MAX_BYTES = 24 * 1024 * 1024;
const DRAFT_VERSION = 1;

function isValidDraft(draft) {
  if (!draft || typeof draft !== 'object') return false;
  const content = draft.content;
  if (!content || typeof content !== 'object') return false;
  if (!Array.isArray(content.outline) || content.outline.length === 0) return false;
  return true;
}

function createDraftStore({ filePath, fsImpl = fs, maxBytes = DEFAULT_MAX_BYTES } = {}) {
  if (!filePath) throw new Error('草稿存储需要指定文件路径');
  const tempPath = `${filePath}.tmp`;

  function load() {
    try {
      if (!fsImpl.existsSync(filePath)) return null;
      const raw = fsImpl.readFileSync(filePath, 'utf8');
      const draft = JSON.parse(raw);
      if (!isValidDraft(draft)) return null;
      return draft;
    } catch (err) {
      console.warn(`Draft load failed (${filePath}): ${err.message || err}`);
      return null;
    }
  }

  // Returns { saved, droppedImages, bytes } — when the draft exceeds maxBytes
  // the illustrations are dropped first, then the draft is rejected.
  function save(draft) {
    if (!isValidDraft(draft)) throw new Error('草稿内容不完整，无法保存');
    let payload = { ...draft, version: DRAFT_VERSION, savedAt: draft.savedAt || Date.now() };
    let json = JSON.stringify(payload);
    let droppedImages = false;
    if (Buffer.byteLength(json, 'utf8') > maxBytes) {
      payload = { ...payload, images: {} };
      json = JSON.stringify(payload);
      droppedImages = true;
      if (Buffer.byteLength(json, 'utf8') > maxBytes) throw new Error('草稿过大，已跳过保存');
    }
    fsImpl.mkdirSync(path.dirname(filePath), { recursive: true });
    fsImpl.writeFileSync(tempPath, json, 'utf8');
    fsImpl.renameSync(tempPath, filePath);
    return { saved: true, droppedImages, bytes: Buffer.byteLength(json, 'utf8') };
  }

  function clear() {
    try {
      if (fsImpl.existsSync(filePath)) fsImpl.unlinkSync(filePath);
      if (fsImpl.existsSync(tempPath)) fsImpl.unlinkSync(tempPath);
      return true;
    } catch (err) {
      console.warn(`Draft clear failed (${filePath}): ${err.message || err}`);
      return false;
    }
  }

  return { filePath, load, save, clear };
}

module.exports = { createDraftStore, isValidDraft, DRAFT_VERSION, DEFAULT_MAX_BYTES };
