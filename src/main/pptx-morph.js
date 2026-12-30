// The Morph transition is one kind of slide transition; the OOXML
// post-processing itself lives in pptx-ooxml.js.
const {
  buildMorphTransitionXml,
  injectTransitionIntoSlideXml,
  applyTransitionsToPptxBuffer
} = require('./pptx-ooxml');

function injectMorphIntoSlideXml(slideXml, options = {}) {
  return injectTransitionIntoSlideXml(slideXml, 'morph', options);
}

async function applyMorphToPptxBuffer(buffer, { enabled = true, speed = 'med', option = 'byObject' } = {}) {
  if (!enabled) return buffer;
  return applyTransitionsToPptxBuffer(buffer, { kind: 'morph', speed, option });
}

module.exports = {
  buildMorphTransitionXml,
  injectMorphIntoSlideXml,
  applyMorphToPptxBuffer
};
