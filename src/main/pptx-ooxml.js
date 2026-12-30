// OOXML post-processing of the PPTX that PptxGenJS wrote.
//
// PptxGenJS exposes no slide transition XML, so the transitions are injected
// into the slide parts afterwards. The standard transitions live in the
// ECMA-376 <p:transition> element; Morph is a Microsoft extension and needs
// the mc:AlternateContent wrapper so that older PowerPoint and WPS fall back
// to a plain fade.
//
// ECMA-376 <p:sld> child order: cSld, clrMapOvr, transition, timing, extLst.
// The transition therefore has to be inserted before <p:timing> or
// <p:extLst>, and after <p:clrMapOvr>.
const JSZip = require('jszip');
const crypto = require('crypto');

const VALID_SPEEDS = new Set(['slow', 'med', 'fast']);

// The standard transitions of ECMA-376, keyed by the id the settings store
// keeps. "morph" is the Microsoft extension and is handled separately.
const TRANSITIONS = {
  none: null,
  fade: '<p:fade/>',
  push: '<p:push dir="u"/>',
  wipe: '<p:wipe dir="r"/>',
  cut: '<p:cut/>',
  dissolve: '<p:dissolve/>',
  split: '<p:split orient="horz" dir="out"/>',
  zoom: '<p:zoom dir="in"/>',
  circle: '<p:circle/>',
  diamond: '<p:diamond/>',
  plus: '<p:plus/>',
  wedge: '<p:wedge/>',
  newsflash: '<p:newsflash/>',
  morph: 'morph'
};

const TRANSITION_IDS = Object.keys(TRANSITIONS);

function normalizeTransition(kind) {
  const value = String(kind || '').toLowerCase();
  return Object.hasOwn(TRANSITIONS, value) ? value : 'none';
}

function buildMorphTransitionXml({ speed = 'med', option = 'byObject' } = {}) {
  const spd = VALID_SPEEDS.has(speed) ? speed : 'med';
  const opt = ['byObject', 'byWord', 'byChar'].includes(option) ? option : 'byObject';
  return `<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">`
    + `<mc:Choice xmlns:p159="http://schemas.microsoft.com/office/powerpoint/2015/09/main" Requires="p159">`
    + `<p:transition spd="${spd}"><p159:morph option="${opt}"/></p:transition>`
    + `</mc:Choice>`
    + `<mc:Fallback>`
    + `<p:transition spd="${spd}"><p:fade/></p:transition>`
    + `</mc:Fallback>`
    + `</mc:AlternateContent>`;
}

function buildTransitionXml(kind, options = {}) {
  const id = normalizeTransition(kind);
  if (id === 'none') return '';
  if (id === 'morph') return buildMorphTransitionXml(options);
  const spd = VALID_SPEEDS.has(options.speed) ? options.speed : 'med';
  return `<p:transition spd="${spd}">${TRANSITIONS[id]}</p:transition>`;
}

function injectTransitionIntoSlideXml(slideXml, kind = 'morph', options = {}) {
  const xml = String(slideXml || '');
  const block = buildTransitionXml(kind, options);
  if (!block) return xml;
  if (xml.includes('<p:transition') || xml.includes('p159:morph')) return xml;
  // ECMA-376 <p:sld> child order: cSld, clrMapOvr, transition, timing, extLst.
  if (xml.includes('<p:timing')) {
    return xml.replace('<p:timing', `${block}<p:timing`);
  }
  if (xml.includes('<p:extLst')) {
    return xml.replace('<p:extLst', `${block}<p:extLst`);
  }
  if (xml.includes('</p:sld>')) {
    return xml.replace('</p:sld>', `${block}</p:sld>`);
  }
  return xml;
}

// The transition belongs to the slide it plays *into*, so slide 1 keeps none
// and slides 2..N carry the effect.
async function applyTransitionsToPptxBuffer(buffer, { kind = 'morph', speed = 'med', option = 'byObject', fromSlide = 2 } = {}) {
  const id = normalizeTransition(kind);
  if (!buffer || id === 'none') return buffer;
  const zip = await JSZip.loadAsync(buffer);
  const slideFiles = Object.keys(zip.files).filter((name) => /^ppt\/slides\/slide(\d+)\.xml$/i.test(name));
  for (const fileName of slideFiles) {
    const match = fileName.match(/^ppt\/slides\/slide(\d+)\.xml$/i);
    const slideNum = match ? Number(match[1]) : 0;
    if (slideNum < fromSlide) continue;
    const rawXml = await zip.file(fileName).async('string');
    const updatedXml = injectTransitionIntoSlideXml(rawXml, id, { speed, option });
    if (updatedXml !== rawXml) {
      zip.file(fileName, updatedXml);
    }
  }
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

// ============= Vector illustrations =============

// The local illustration engine draws SVG, but PptxGenJS can only embed a
// raster image. The raster (JPEG) stays as the fallback for WPS and old
// PowerPoint, and the SVG is added next to it the way PowerPoint itself
// stores an SVG picture: the <a:blip> keeps pointing at the raster and an
// <asvg:svgBlip> extension points at the vector.
const SVG_BLIP_EXT_URI = '{96DAC541-7B7A-43D3-8B79-37D633B846F1}';
const ASVG_NS = 'http://schemas.microsoft.com/office/drawing/2016/SVG/main';

function svgDataUrlToBuffer(dataUrl) {
  const match = /^data:image\/svg\+xml;base64,(.+)$/i.exec(String(dataUrl || '').trim());
  if (!match) return null;
  return Buffer.from(match[1], 'base64');
}

function dataUrlToBuffer(dataUrl) {
  const match = /^data:image\/[a-z.+-]+;base64,(.+)$/i.exec(String(dataUrl || '').trim());
  if (!match) return null;
  return Buffer.from(match[1], 'base64');
}

// The media file of a slide is found by its bytes: the raster that was
// embedded and the vector that belongs to it are the same picture.
async function mediaNameByContent(zip, buffer) {
  const wanted = crypto.createHash('sha1').update(buffer).digest('hex');
  for (const name of Object.keys(zip.files)) {
    if (!/^ppt\/media\/image-\d+-\d+\.(png|jpe?g)$/i.test(name)) continue;
    const entry = zip.file(name);
    if (!entry) continue;
    const data = await entry.async('nodebuffer');
    if (crypto.createHash('sha1').update(data).digest('hex') === wanted) return name.replace(/^ppt\/media\//i, '');
  }
  return null;
}

function nextRelationshipId(relsXml) {
  const ids = [...String(relsXml || '').matchAll(/Id="rId(\d+)"/g)].map((m) => Number(m[1]));
  return `rId${(ids.length ? Math.max(...ids) : 0) + 1}`;
}

// Adds the vector to the <a:blip> of the picture that shows the raster.
function injectSvgIntoSlideXml(slideXml, relId) {
  const xml = String(slideXml || '');
  if (xml.includes(SVG_BLIP_EXT_URI)) return null;
  // A blip is written either as "<a:blip ...>" with a closing tag or as a
  // self-closing element; the extension needs an opening tag in both cases.
  const pattern = /<a:blip r:embed="(rId\d+)"(\s*\/?)>/;
  const match = pattern.exec(xml);
  if (!match) return null;
  const ext = `<a:extLst><a:ext uri="${SVG_BLIP_EXT_URI}">`
    + `<asvg:svgBlip xmlns:asvg="${ASVG_NS}" r:embed="${relId}"/>`
    + `</a:ext></a:extLst>`;
  if (match[2].trim() === '/') {
    return xml.replace(pattern, `<a:blip r:embed="${match[1]}">${ext}</a:blip>`);
  }
  return xml.replace(pattern, `<a:blip r:embed="${match[1]}">${ext}`);
}

// Adds the vector illustrations to the deck. `images` maps the raster data
// URL of a page to its vector counterpart.
async function applyVectorImagesToPptxBuffer(buffer, images = {}) {
  const entries = Object.entries(images || {}).filter(([, svg]) => svgDataUrlToBuffer(svg));
  if (!buffer || entries.length === 0) return buffer;
  const zip = await JSZip.loadAsync(buffer);

  for (const [rasterUrl, svgUrl] of entries) {
    const rasterBuffer = dataUrlToBuffer(rasterUrl);
    if (!rasterBuffer || rasterBuffer.length === 0) continue;
    const mediaName = await mediaNameByContent(zip, rasterBuffer);
    if (!mediaName) continue;
    const svgBuffer = svgDataUrlToBuffer(svgUrl);
    if (!svgBuffer) continue;

    const svgName = mediaName.replace(/\.(png|jpe?g)$/i, '.svg');
    zip.file(`ppt/media/${svgName}`, svgBuffer, { createFolders: false });

    // Find the slide that references the raster and give it a relationship
    // for the vector.
    const slideFiles = Object.keys(zip.files).filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name));
    for (const slideFile of slideFiles) {
      const relsFile = slideFile.replace(/([^/]+)$/, '_rels/$1.rels');
      const relsXml = zip.file(relsFile) ? await zip.file(relsFile).async('string') : '';
      if (!relsXml.includes(`Target="../media/${mediaName}"`)) continue;
      const relId = nextRelationshipId(relsXml);
      const updatedRels = relsXml.replace(
        '</Relationships>',
        `<Relationship Id="${relId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${svgName}"/></Relationships>`
      );
      zip.file(relsFile, updatedRels);

      const slideXml = await zip.file(slideFile).async('string');
      const updatedSlide = injectSvgIntoSlideXml(slideXml, relId);
      if (updatedSlide) zip.file(slideFile, updatedSlide);
      break;
    }
  }
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

module.exports = {
  TRANSITIONS,
  TRANSITION_IDS,
  normalizeTransition,
  buildMorphTransitionXml,
  buildTransitionXml,
  injectTransitionIntoSlideXml,
  applyTransitionsToPptxBuffer,
  applyVectorImagesToPptxBuffer,
  injectSvgIntoSlideXml
};
