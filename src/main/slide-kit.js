// Shared slide primitives: grid, type faces, header/footer, badges, text
// fitting and image placement helpers used by every layout module.
const { themeLabels } = require('./deck-labels');
const { CANVAS_ASPECT } = require('./visual-art');

const SLIDE_W = 10;
const SLIDE_H = 5.625;
const MARGIN_X = 0.7;
const CONTENT_W = SLIDE_W - MARGIN_X * 2;
const FOOTER_Y = 5.1;
const FONT = 'Microsoft YaHei';
const FONT_NUM = 'Arial';
const FONT_QUOTE = 'Georgia';
const LINE_FACTOR = 1.22;

// Soft single-layer shadow for cards; kept low-opacity so it survives printing
// and never competes with the typography.
const CARD_SHADOW = {
  type: 'outer',
  color: '1A2230',
  opacity: 0.08,
  blur: 12,
  offset: 3,
  angle: 90
};

const COVER_VARIANTS = ['split', 'bleed', 'band'];

// Illustrations are painted on a 5:6 portrait canvas (1000 × 1200). Every
// placement frame — cover panel, split column, bleed column and the preview
// pane — uses the same ratio, so `cover` cropping never cuts the artwork and
// the preview matches the exported PPTX pixel for pixel.
const IMAGE_ASPECT = CANVAS_ASPECT;

function imageFrameWidth(height) {
  return height * IMAGE_ASPECT;
}

// Deterministic cover composition picker: the same deck title always gets the
// same poster composition across preview renders and PPTX exports.
function pickCoverVariant(title) {
  const text = String(title || '');
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return COVER_VARIANTS[hash % COVER_VARIANTS.length];
}

function pad2(value) {
  return String(value).padStart(2, '0');
}

function addRect(slide, pptx, { x, y, w, h, color, transparency = 0, radius = 0, line = null, shadow = null, objectName = '' }) {
  const fill = transparency > 0 ? { color, transparency } : { color };
  const shape = radius > 0 ? pptx.ShapeType.roundRect : pptx.ShapeType.rect;
  const props = { x, y, w, h, fill };
  if (radius > 0) props.rectRadius = radius;
  if (line) props.line = line;
  if (objectName) props.objectName = objectName;
  // PptxGenJS mutates shadow values in place while serialising, so every shape
  // must get its own copy (otherwise shared presets explode across slides).
  if (shadow) props.shadow = { ...shadow };
  slide.addShape(shape, props);
}

function addEllipse(slide, pptx, { x, y, w, h, color, transparency = 0, objectName = '' }) {
  const fill = transparency > 0 ? { color, transparency } : { color };
  const props = { x, y, w, h, fill };
  if (objectName) props.objectName = objectName;
  slide.addShape(pptx.ShapeType.ellipse, props);
}

function addBadge(slide, pptx, theme, { x, y, size, text, fill, color, fontSize }) {
  addEllipse(slide, pptx, { x, y, w: size, h: size, color: fill || theme.primary });
  slide.addText(String(text), {
    x, y, w: size, h: size,
    fontFace: (theme && theme.numFont) || FONT_NUM,
    fontSize: fontSize || Math.min(12, Math.max(9, size * 30)),
    bold: true,
    color: color || theme.onPrimary,
    align: 'center',
    valign: 'middle',
    margin: 0
  });
}

function newSlide(pptx, theme, background) {
  const slide = pptx.addSlide();
  slide.background = { color: background || theme.bg };
  return slide;
}

function addFooter(slide, pptx, theme, { pageNum, total, footerText, onColor = false, x = MARGIN_X, width = CONTENT_W }) {
  const textColor = onColor ? theme.onPrimary : theme.muted;
  const lineColor = onColor ? theme.onPrimary : theme.line;
  const numW = 1.0;
  addRect(slide, pptx, {
    x, y: FOOTER_Y, w: width, h: 0.008,
    color: lineColor, transparency: onColor ? 72 : 0, objectName: '!!footer-rule'
  });
  slide.addText(footerText || '', {
    x, y: FOOTER_Y + 0.09, w: Math.max(width - numW - 0.2, 0.8), h: 0.26,
    fontFace: (theme && theme.font) || FONT, fontSize: 9, color: textColor, margin: 0, fit: 'shrink'
  });
  slide.addText(`${pad2(pageNum)} / ${pad2(total)}`, {
    x: x + width - numW, y: FOOTER_Y + 0.09, w: numW, h: 0.26,
    fontFace: (theme && theme.numFont) || FONT_NUM, fontSize: 9, bold: true, color: textColor, align: 'right', margin: 0
  });
}

// Approximate advance width of a glyph in em units. CJK / fullwidth characters
// occupy a full em, Latin uppercase and digits are slightly wider than lowercase.
function charWidthEm(ch) {
  const code = ch.codePointAt(0) || 0;
  if (code >= 0x2E80) return 1.0;
  if (code >= 0x2000 && code <= 0x206F) return 0.85;
  if (ch === ' ') return 0.3;
  if (/[A-Z0-9]/.test(ch)) return 0.62;
  return 0.52;
}

// A Latin word cannot break in the middle, so it travels as one unit; a CJK
// character may break anywhere. Packing whole words into a line is what makes
// the line count match what a renderer produces: dividing the total width by
// the box width assumes perfect packing and therefore under-counts the lines
// of a mixed Chinese/English paragraph.
const WORD_CHAR_RE = /[A-Za-z0-9@#$%&'’.,:;!?()[\]“”‘’-]/;

function breakUnits(paragraph) {
  const units = [];
  let word = '';
  let wordWidth = 0;
  const flush = () => {
    if (!word) return;
    units.push({ width: wordWidth, chars: word.length });
    word = '';
    wordWidth = 0;
  };
  for (const ch of paragraph) {
    if (WORD_CHAR_RE.test(ch)) {
      word += ch;
      wordWidth += charWidthEm(ch);
      continue;
    }
    flush();
    units.push({ width: charWidthEm(ch), chars: 1 });
  }
  flush();
  return units;
}

// The number of lines the text needs in a box of widthIn inches.
// `bold` and `charSpacing` (in points) are what the caller is about to render,
// so the estimate has to know about them.
function estimateTextLines(text, fontSize, widthIn, options = {}) {
  const emIn = fontSize / 72;
  const usableW = Math.max(widthIn - 0.06, 0.3);
  const boldFactor = options.bold ? 1.05 : 1;
  const spacingIn = (options.charSpacing || 0) / 72;
  let lines = 0;
  for (const paragraph of String(text ?? '').split('\n')) {
    if (!paragraph) {
      lines += 1;
      continue;
    }
    const units = breakUnits(paragraph);
    let used = 0;
    let count = 1;
    for (const unit of units) {
      const width = unit.width * emIn * boldFactor + spacingIn * unit.chars;
      if (used > 0 && used + width > usableW) {
        count += 1;
        used = width;
      } else {
        used += width;
      }
    }
    lines += count;
  }
  return lines;
}

function estimateTextHeight(text, fontSize, widthIn, lineSpacing = 1.2, options = {}) {
  const lines = estimateTextLines(text, fontSize, widthIn, options);
  return (lines * fontSize * LINE_FACTOR * lineSpacing) / 72;
}

// Shrink a font size until the estimated wrapped height fits the box. This
// keeps CJK paragraphs from relying on PowerPoint's autofit alone, which WPS
// and some previewers render differently.
function fitFontSize(text, { width, height, fontSize, minSize = 11, lineSpacing = 1.2, bold = false, charSpacing = 0 }) {
  const options = { bold, charSpacing };
  let current = fontSize;
  while (current > minSize && estimateTextHeight(text, current, width, lineSpacing, options) > height) {
    current -= 1;
  }
  return current;
}

function drawSummaryBox(slide, pptx, theme, { x, y, width, summary, height = 0.62, fontSize = 13.5, onDark = false }) {
  if (onDark) {
    addRect(slide, pptx, { x, y, w: width, h: height, color: theme.onPrimary, transparency: 86, radius: 0.08 });
    addRect(slide, pptx, { x, y: y + 0.09, w: 0.07, h: height - 0.18, color: theme.accentOnPrimary });
    slide.addText(summary, {
      x: x + 0.24, y, w: width - 0.44, h: height, fontFace: (theme && theme.font) || FONT, fontSize, bold: true, color: theme.onPrimary,
      margin: 0, valign: 'middle', fit: 'shrink', lineSpacingMultiple: 1.15
    });
    return;
  }
  addRect(slide, pptx, {
    x, y, w: width, h: height, color: theme.surfaceAlt, radius: 0.08,
    line: { color: theme.line, width: 0.75 }
  });
  addRect(slide, pptx, { x, y: y + 0.09, w: 0.07, h: height - 0.18, color: theme.primary });
  const isCompact = width < COMPACT_MAX_WIDTH;
  if (!isCompact) {
    slide.addText(themeLabels(theme).summaryLabel, {
      x: x + 0.22, y, w: 0.74, h: height, fontFace: (theme && theme.font) || FONT, fontSize: 9, bold: true,
      color: theme.primaryText, margin: 0, valign: 'middle', charSpacing: 1
    });
    addRect(slide, pptx, { x: x + 1.04, y: y + 0.15, w: 0.008, h: height - 0.3, color: theme.line });
  }
  const textX = x + (isCompact ? 0.22 : 1.16);
  const textW = x + width - 0.18 - textX;
  const fitted = fitFontSize(summary, {
    width: textW, height: height - 0.08, fontSize: isCompact ? 12 : fontSize, minSize: 10, lineSpacing: 1.1
  });
  slide.addText(summary, {
    x: textX, y, w: textW, h: height, fontFace: (theme && theme.font) || FONT, fontSize: fitted, bold: true, color: theme.ink,
    margin: 0, valign: 'middle', fit: 'shrink', lineSpacingMultiple: 1.1
  });
}

// Vertical budget of the header block. The diagram engine has to place its
// canvas below the header, so these numbers live here as the single source of
// truth and are derived from the very inputs addHeader() draws with.
const HEADER_BOTTOM_PLAIN = 1.72;
const HEADER_TITLE_Y = 0.52;
const HEADER_TITLE_H = 0.62;
const HEADER_TITLE_H_COMPACT = 0.82;
const HEADER_TITLE_GAP = 0.1;
const HEADER_SUMMARY_BOX_H = 0.62;
const HEADER_SUMMARY_PAD = 0.14;
// Below this width the column is too narrow for the two-line title variant
// (header) and for the "核心判断" label (summary box).
const COMPACT_MAX_WIDTH = 5;

// Bottom edge of the header block, in slide inches. `hasSummary` mirrors the
// branch addHeader() takes, so the caller and the renderer always agree.
function headerBottom({ width = CONTENT_W, hasSummary = false } = {}) {
  if (!hasSummary) return HEADER_BOTTOM_PLAIN;
  const titleH = width < COMPACT_MAX_WIDTH ? HEADER_TITLE_H_COMPACT : HEADER_TITLE_H;
  return HEADER_TITLE_Y + titleH + HEADER_TITLE_GAP + HEADER_SUMMARY_BOX_H + HEADER_SUMMARY_PAD;
}

function addHeader(slide, pptx, theme, { title, eyebrow, width = CONTENT_W, titleSize = 25, summary = '' }) {
  const keyMessage = String(summary || '').trim();
  if (!keyMessage) {
    addRect(slide, pptx, { x: MARGIN_X, y: 0.46, w: 0.15, h: 0.15, color: theme.accentOnLight, objectName: '!!header-accent' });
    slide.addText(eyebrow || '', {
      x: MARGIN_X + 0.28, y: 0.39, w: Math.max(width - 0.28, 1.2), h: 0.3,
      fontFace: (theme && theme.font) || FONT, fontSize: 9.5, color: theme.muted, margin: 0, charSpacing: 1.2, fit: 'shrink'
    });
    const fitted = fitFontSize(title || '', {
      width, height: 0.62, fontSize: titleSize, minSize: 15, lineSpacing: 1.0, bold: true, charSpacing: -0.3
    });
    slide.addText(title || '', {
      x: MARGIN_X, y: 0.7, w: width, h: 0.62,
      fontFace: (theme && theme.font) || FONT, fontSize: fitted, bold: true, charSpacing: -0.3,
      color: theme.ink, margin: 0, valign: 'middle', fit: 'shrink', lineSpacingMultiple: 1.12
    });
    addRect(slide, pptx, { x: MARGIN_X, y: 1.42, w: width, h: 0.008, color: theme.line, objectName: '!!header-rule' });
    addRect(slide, pptx, { x: MARGIN_X, y: 1.4, w: 0.62, h: 0.05, color: theme.primary, objectName: '!!header-bar' });
    return headerBottom({ width, hasSummary: false });
  }
  const isCompact = width < COMPACT_MAX_WIDTH;
  addRect(slide, pptx, { x: MARGIN_X, y: 0.31, w: 0.15, h: 0.15, color: theme.accentOnLight, objectName: '!!header-accent' });
  slide.addText(eyebrow || '', {
    x: MARGIN_X + 0.28, y: 0.24, w: Math.max(width - 0.28, 1.2), h: 0.28,
    fontFace: (theme && theme.font) || FONT, fontSize: 9.5, color: theme.muted, margin: 0, charSpacing: 1.2, fit: 'shrink'
  });
  const titleH = isCompact ? HEADER_TITLE_H_COMPACT : HEADER_TITLE_H;
  const baseSize = isCompact ? Math.min(titleSize, 20) : titleSize;
  const fitted = fitFontSize(title || '', {
    width, height: titleH, fontSize: baseSize, minSize: 14, lineSpacing: 1.0, bold: true, charSpacing: -0.3
  });
  slide.addText(title || '', {
    x: MARGIN_X, y: HEADER_TITLE_Y, w: width, h: titleH,
    fontFace: (theme && theme.font) || FONT, fontSize: fitted, bold: true, charSpacing: -0.3,
    color: theme.ink, margin: 0, valign: 'middle', fit: 'shrink', lineSpacingMultiple: 1.12
  });
  const boxY = HEADER_TITLE_Y + titleH + HEADER_TITLE_GAP;
  drawSummaryBox(slide, pptx, theme, { x: MARGIN_X, y: boxY, width, summary: keyMessage });
  return headerBottom({ width, hasSummary: true });
}

// PptxGenJS computes `cover` cropping from the aspect ratio of the w/h given
// to addImage(), then resizes the frame to sizing.w/h. We therefore pass an
// intrinsic-ratio pair as w/h and the real frame via sizing, which turns the
// old stretch-to-box behaviour into a centre-crop.
function buildImagePlacement({ x, y, w, h, imageWidth, imageHeight }) {
  const hasSize = Number.isFinite(imageWidth) && Number.isFinite(imageHeight)
    && imageWidth > 0 && imageHeight > 0;
  if (!hasSize) return { x, y, w, h };
  return {
    x,
    y,
    w,
    h: w * (imageHeight / imageWidth),
    sizing: { type: 'cover', w, h }
  };
}

function addCoverImage(slide, pptx, { data, x, y, w, h, width, height, altText, objectName = '' }) {
  const placement = buildImagePlacement({ x, y, w, h, imageWidth: width, imageHeight: height });
  const props = { data, ...placement, altText };
  if (objectName) props.objectName = objectName;
  slide.addImage(props);
}

module.exports = {
  SLIDE_W,
  SLIDE_H,
  MARGIN_X,
  CONTENT_W,
  FONT,
  FONT_NUM,
  FONT_QUOTE,
  CARD_SHADOW,
  imageFrameWidth,
  pad2,
  pickCoverVariant,
  addRect,
  addEllipse,
  addBadge,
  newSlide,
  addFooter,
  addHeader,
  headerBottom,
  drawSummaryBox,
  estimateTextLines,
  estimateTextHeight,
  fitFontSize,
  buildImagePlacement,
  addCoverImage
};
