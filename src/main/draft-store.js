// Local draft persistence: one JSON file under Electron's userData directory.
// Writes are atomic (temp file + rename) and size-capped so a huge deck can
// never fill the disk or block startup.
//
// The illustrations themselves are NOT part of the draft document: they are
// stored as individual files next to it and the draft only keeps a reference.
// A deck with twenty illustrations used to push three megabytes of base64
// through IPC and through JSON.stringify on every autosave.
const { log } = require('./log');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DEFAULT_MAX_BYTES = 24 * 1024 * 1024;
const DRAFT_VERSION = 1;
const IMAGE_DIR_NAME = 'illustrations';
const MIME_EXTENSIONS = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/gif': '.gif',
  'image/webp': '.webp'
};
const DATA_URL_RE = /^data:([a-z/+.-]+);base64,([A-Za-z0-9+/=\s]+)$/i;

function decodeDataUrl(dataUrl) {
  const match = DATA_URL_RE.exec(String(dataUrl || '').trim());
  if (!match) throw new Error('不是有效的图片 data URL');
  const mime = match[1].toLowerCase();
  const extension = MIME_EXTENSIONS[mime];
  if (!extension) throw new Error(`不支持的图片格式：${mime}`);
  return { buffer: Buffer.from(match[2].replace(/\s+/g, ''), 'base64'), mime, extension };
}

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
  const imageDir = path.join(path.dirname(filePath), IMAGE_DIR_NAME);

  function load() {
    try {
      if (!fsImpl.existsSync(filePath)) return null;
      const raw = fsImpl.readFileSync(filePath, 'utf8');
      const draft = JSON.parse(raw);
      if (!isValidDraft(draft)) return null;
      return draft;
    } catch (err) {
      log.warn(`Draft load failed (${filePath}): ${err.message || err}`);
      return null;
    }
  }

  // Stores an illustration as its own file and returns the name to reference
  // it by. The name is derived from the content, so the same picture is never
  // written twice and a redrawn page produces a new file.
  function saveImage(dataUrl) {
    const { buffer, extension } = decodeDataUrl(dataUrl);
    if (buffer.length === 0) throw new Error('图片内容为空');
    const name = `${crypto.createHash('sha1').update(buffer).digest('hex')}${extension}`;
    const target = path.join(imageDir, name);
    if (fsImpl.existsSync(target)) return name;
    fsImpl.mkdirSync(imageDir, { recursive: true });
    fsImpl.writeFileSync(target, buffer);
    return name;
  }

  // Reads a stored illustration back as a data URL for the preview.
  function readImage(name) {
    const safeName = String(name || '');
    // A reference must never be able to point outside the illustration folder.
    if (!/^[a-f0-9]{40}\.[a-z]+$/i.test(safeName)) throw new Error('非法的配图文件名');
    const buffer = fsImpl.readFileSync(path.join(imageDir, safeName));
    const extension = path.extname(safeName).slice(1).toLowerCase();
    const mime = Object.keys(MIME_EXTENSIONS).find((key) => MIME_EXTENSIONS[key] === `.${extension}`);
    return `data:${mime || 'image/jpeg'};base64,${buffer.toString('base64')}`;
  }

  // Removes illustration files the draft no longer references, so the folder
  // does not grow without bound.
  function pruneImages(references) {
    const keep = new Set(Object.values(references || {}).map((value) => String(value)));
    let removed = 0;
    try {
      if (!fsImpl.existsSync(imageDir)) return removed;
      for (const entry of fsImpl.readdirSync(imageDir)) {
        if (keep.has(entry)) continue;
        try {
          fsImpl.unlinkSync(path.join(imageDir, entry));
          removed += 1;
        } catch (err) {
          log.warn(`Draft image cleanup failed (${entry}): ${err.message || err}`);
        }
      }
    } catch (err) {
      log.warn(`Draft image folder cleanup failed: ${err.message || err}`);
    }
    return removed;
  }

  // Returns { saved, droppedImages, bytes } — when the draft exceeds maxBytes
  // the inline images are dropped first, then the draft is rejected.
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
    pruneImages(payload.imageRefs);
    return { saved: true, droppedImages, bytes: Buffer.byteLength(json, 'utf8') };
  }

  function clear() {
    try {
      if (fsImpl.existsSync(filePath)) fsImpl.unlinkSync(filePath);
      if (fsImpl.existsSync(tempPath)) fsImpl.unlinkSync(tempPath);
      pruneImages({});
      return true;
    } catch (err) {
      log.warn(`Draft clear failed (${filePath}): ${err.message || err}`);
      return false;
    }
  }

  return { filePath, imageDir, load, save, saveImage, readImage, pruneImages, clear };
}

module.exports = {
  createDraftStore,
  isValidDraft,
  DRAFT_VERSION,
};
