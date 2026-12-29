// Tolerant JSON recovery for model replies. Providers occasionally emit
// malformed JSON (missing commas between array elements, trailing commas, raw
// newlines inside strings) or stop mid-object at the output-token limit. These
// helpers repair syntax first and only then salvage complete page objects, so
// a truncated reply still yields the pages the model actually finished instead
// of dropping the whole plan.
const FENCE_RE = /```(?:json|JSON)?\s*([\s\S]*?)```/;
const PRIMITIVE_RE = /^(?:-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)/;

function stripFences(text) {
  const raw = String(text ?? '').replace(/^\uFEFF/, '').trim();
  const fenced = raw.match(FENCE_RE);
  return (fenced ? fenced[1] : raw).trim();
}

function tryParseJson(candidate) {
  if (!candidate) return null;
  try {
    const parsed = JSON.parse(candidate);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function readJsonString(text, start) {
  let out = '"';
  let escape = false;
  for (let i = start + 1; i < text.length; i += 1) {
    const ch = text[i];
    if (escape) {
      out += ch;
      escape = false;
      continue;
    }
    if (ch === '\\') {
      out += ch;
      escape = true;
      continue;
    }
    if (ch === '\n') {
      out += '\\n';
      continue;
    }
    if (ch === '\t') {
      out += '\\t';
      continue;
    }
    if (ch === '\r') continue;
    if (ch === '"') return { text: `${out}"`, next: i + 1 };
    out += ch;
  }
  return { text: `${out}"`, next: text.length };
}

// Tokenises loosely and re-emits valid JSON: inserts missing commas between
// sibling values, drops trailing/duplicated commas and escapes raw control
// characters inside strings. Stray non-JSON characters are skipped.
function repairJsonText(input) {
  const text = String(input ?? '');
  let out = '';
  let pendingValue = false;
  const stack = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (/\s/.test(ch)) {
      out += ch;
      i += 1;
      continue;
    }
    if (ch === '"') {
      if (pendingValue) out += ',';
      const str = readJsonString(text, i);
      out += str.text;
      i = str.next;
      pendingValue = true;
      continue;
    }
    if (ch === '{' || ch === '[') {
      if (pendingValue) out += ',';
      stack.push(ch);
      out += ch;
      pendingValue = false;
      i += 1;
      continue;
    }
    if (ch === '}' || ch === ']') {
      out = out.replace(/,\s*$/, '');
      stack.pop();
      out += ch;
      pendingValue = true;
      i += 1;
      continue;
    }
    if (ch === ',') {
      out = out.replace(/,\s*$/, '');
      out += ',';
      pendingValue = false;
      i += 1;
      continue;
    }
    if (ch === ':') {
      out += ':';
      pendingValue = false;
      i += 1;
      continue;
    }
    const primitive = text.slice(i).match(PRIMITIVE_RE);
    if (primitive) {
      if (pendingValue) out += ',';
      out += primitive[0];
      pendingValue = true;
      i += primitive[0].length;
      continue;
    }
    i += 1;
  }
  return out;
}

function extractCandidate(cleaned) {
  const objStart = cleaned.indexOf('{');
  const arrStart = cleaned.indexOf('[');
  let start = objStart;
  if (arrStart >= 0 && (objStart < 0 || arrStart < objStart)) start = arrStart;
  if (start < 0) return '';
  const close = cleaned[start] === '{' ? '}' : ']';
  const end = cleaned.lastIndexOf(close);
  if (end <= start) return cleaned.slice(start);
  return cleaned.slice(start, end + 1);
}

function collectPageObjects(text, bracket) {
  const pages = [];
  let depth = 0;
  let inString = false;
  let escape = false;
  let objStart = -1;
  for (let i = bracket + 1; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escape) escape = false;
      else if (ch === '\\') escape = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === '{') {
      if (depth === 0) objStart = i;
      depth += 1;
      continue;
    }
    if (ch === '}') {
      depth -= 1;
      if (depth === 0 && objStart >= 0) {
        const slice = text.slice(objStart, i + 1);
        const page = tryParseJson(slice) || tryParseJson(repairJsonText(slice));
        if (page && !Array.isArray(page)) pages.push(page);
        objStart = -1;
      }
      if (depth < 0) break;
      continue;
    }
    if (ch === ']' && depth === 0) break;
  }
  return pages;
}

function salvageTitle(head) {
  const match = head.match(/"title"\s*:\s*"((?:[^"\\]|\\.)*)"/);
  if (!match) return '';
  try {
    return String(JSON.parse(`"${match[1]}"`));
  } catch {
    return match[1];
  }
}

function salvageOutlineObjects(text) {
  const outlineKey = String(text).search(/"outline"\s*:/);
  let bracket = outlineKey >= 0 ? text.indexOf('[', outlineKey) : -1;
  if (bracket < 0) bracket = text.indexOf('[');
  if (bracket < 0) return null;
  const head = outlineKey >= 0 ? text.slice(0, outlineKey) : '';
  const pages = collectPageObjects(text, bracket);
  if (pages.length === 0) return null;
  return { title: salvageTitle(head), outline: pages };
}

// Returns { plan, partial } where partial=true means the reply was truncated or
// syntactically broken and only complete page objects could be recovered.
function extractOutlinePlan(reply) {
  const cleaned = stripFences(reply);
  const candidate = extractCandidate(cleaned);
  const direct = tryParseJson(candidate);
  if (direct) return { plan: direct, partial: false };
  const repaired = repairJsonText(candidate);
  const fixed = tryParseJson(repaired);
  if (fixed) return { plan: fixed, partial: false };
  const salvaged = salvageOutlineObjects(cleaned);
  if (salvaged) return { plan: salvaged, partial: true };
  return { plan: null, partial: false };
}

module.exports = {
  repairJsonText,
  extractOutlinePlan,
  stripFences
};
