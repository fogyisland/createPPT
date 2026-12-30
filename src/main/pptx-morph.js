// Office 365 Morph transition OOXML post-processor.
// PptxGenJS does not expose slide transition XML natively, so we inject a
// standards-compliant <mc:AlternateContent> block into slides 2..N:
//   - Office 365 / PowerPoint 2019+ executes <p159:morph option="byObject"/>
//   - Legacy PowerPoint / WPS gracefully falls back to <p:fade/>
const JSZip = require('jszip');

const VALID_SPEEDS = new Set(['slow', 'med', 'fast']);
const VALID_OPTIONS = new Set(['byObject', 'byWord', 'byChar']);

function buildMorphTransitionXml({ speed = 'med', option = 'byObject' } = {}) {
  const spd = VALID_SPEEDS.has(speed) ? speed : 'med';
  const opt = VALID_OPTIONS.has(option) ? option : 'byObject';
  return `<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">`
    + `<mc:Choice xmlns:p159="http://schemas.microsoft.com/office/powerpoint/2015/09/main" Requires="p159">`
    + `<p:transition spd="${spd}"><p159:morph option="${opt}"/></p:transition>`
    + `</mc:Choice>`
    + `<mc:Fallback>`
    + `<p:transition spd="${spd}"><p:fade/></p:transition>`
    + `</mc:Fallback>`
    + `</mc:AlternateContent>`;
}

function injectMorphIntoSlideXml(slideXml, options = {}) {
  const xml = String(slideXml || '');
  if (!xml || xml.includes('p159:morph') || xml.includes('<p:transition')) {
    return xml;
  }
  const block = buildMorphTransitionXml(options);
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

async function applyMorphToPptxBuffer(buffer, { enabled = true, speed = 'med', option = 'byObject' } = {}) {
  if (!enabled || !buffer) return buffer;
  const zip = await JSZip.loadAsync(buffer);
  const slideFiles = Object.keys(zip.files).filter((name) => /^ppt\/slides\/slide(\d+)\.xml$/i.test(name));
  for (const fileName of slideFiles) {
    const match = fileName.match(/^ppt\/slides\/slide(\d+)\.xml$/i);
    const slideNum = match ? Number(match[1]) : 0;
    // Slide 1 is the opening slide; Morph animates from Slide N-1 to Slide N.
    if (slideNum < 2) continue;
    const rawXml = await zip.file(fileName).async('string');
    const updatedXml = injectMorphIntoSlideXml(rawXml, { speed, option });
    if (updatedXml !== rawXml) {
      zip.file(fileName, updatedXml);
    }
  }
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

module.exports = {
  buildMorphTransitionXml,
  injectMorphIntoSlideXml,
  applyMorphToPptxBuffer
};
