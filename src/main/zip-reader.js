// Minimal read-only ZIP reader for Office Open XML files (.docx / .pptx).
// Parses the central directory and inflates stored / deflated entries with the
// built-in zlib module, so no third-party archive dependency is required.
const zlib = require('zlib');

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;

function findEndOfCentralDirectory(buf) {
  const min = Math.max(0, buf.length - 0xffff - 22);
  for (let i = buf.length - 22; i >= min; i -= 1) {
    if (buf.readUInt32LE(i) === EOCD_SIGNATURE) return i;
  }
  return -1;
}

function readCentralEntries(buf, eocd) {
  const count = buf.readUInt16LE(eocd + 10);
  const offset = buf.readUInt32LE(eocd + 16);
  if (count === 0xffff || offset === 0xffffffff) {
    throw new Error('暂不支持 ZIP64 格式的超大文档');
  }
  const entries = new Map();
  let cursor = offset;
  for (let i = 0; i < count; i += 1) {
    if (cursor + 46 > buf.length || buf.readUInt32LE(cursor) !== CENTRAL_SIGNATURE) {
      throw new Error('ZIP 文档目录已损坏，无法解析');
    }
    const entry = readCentralEntry(buf, cursor);
    entries.set(entry.name, entry);
    cursor += 46 + entry.nameLen + entry.extraLen + entry.commentLen;
  }
  return entries;
}

function readCentralEntry(buf, cursor) {
  const method = buf.readUInt16LE(cursor + 10);
  const compressedSize = buf.readUInt32LE(cursor + 20);
  const nameLen = buf.readUInt16LE(cursor + 28);
  const extraLen = buf.readUInt16LE(cursor + 30);
  const commentLen = buf.readUInt16LE(cursor + 32);
  const localOffset = buf.readUInt32LE(cursor + 42);
  const name = buf.toString('utf8', cursor + 46, cursor + 46 + nameLen);
  return { name, method, compressedSize, localOffset, nameLen, extraLen, commentLen };
}

function readEntryBuffer(buf, entry) {
  const cursor = entry.localOffset;
  if (cursor + 30 > buf.length || buf.readUInt32LE(cursor) !== LOCAL_SIGNATURE) {
    throw new Error(`ZIP 条目头部损坏：${entry.name}`);
  }
  const nameLen = buf.readUInt16LE(cursor + 26);
  const extraLen = buf.readUInt16LE(cursor + 28);
  const start = cursor + 30 + nameLen + extraLen;
  const data = buf.subarray(start, start + entry.compressedSize);
  if (entry.method === 0) return Buffer.from(data);
  if (entry.method === 8) return zlib.inflateRawSync(data);
  throw new Error(`不支持的 ZIP 压缩方式（${entry.method}）：${entry.name}`);
}

function openZip(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 22) throw new Error('文件内容为空或不是有效的 ZIP 文档');
  const eocd = findEndOfCentralDirectory(buf);
  if (eocd < 0) throw new Error('不是有效的 ZIP / Office 文档');
  const entries = readCentralEntries(buf, eocd);
  const readEntry = (name) => {
    const entry = entries.get(name);
    return entry ? readEntryBuffer(buf, entry) : null;
  };
  return {
    has: (name) => entries.has(name),
    names: () => Array.from(entries.keys()),
    readBuffer: readEntry,
    readText: (name) => {
      const data = readEntry(name);
      return data ? data.toString('utf8') : null;
    }
  };
}

module.exports = { openZip };
