// The slide transitions are written into the PPTX after PptxGenJS produced it,
// so they are not covered by the preview: the XML has to be checked.
import { describe, it, expect } from 'vitest';
import {
  TRANSITIONS,
  TRANSITION_IDS,
  normalizeTransition,
  buildTransitionXml,
  injectTransitionIntoSlideXml,
  applyTransitionsToPptxBuffer,
  applyVectorImagesToPptxBuffer,
  injectSvgIntoSlideXml
} from '../src/main/pptx-ooxml.js';
import { buildMorphTransitionXml, injectMorphIntoSlideXml } from '../src/main/pptx-morph.js';

describe('slide transitions', () => {
  it('knows the standard transitions and the Morph extension', () => {
    expect(TRANSITION_IDS).toContain('morph');
    expect(TRANSITION_IDS).toContain('fade');
    expect(TRANSITION_IDS).toContain('none');
    expect(Object.keys(TRANSITIONS).length).toBe(TRANSITION_IDS.length);
  });

  it('falls back to none for an unknown transition', () => {
    expect(normalizeTransition('nonsense')).toBe('none');
    expect(normalizeTransition('')).toBe('none');
    expect(normalizeTransition(undefined)).toBe('none');
    expect(normalizeTransition('FADE')).toBe('fade');
    expect(buildTransitionXml('nonsense')).toBe('');
  });

  it('writes a standard transition as a p:transition element', () => {
    const xml = buildTransitionXml('wipe', { speed: 'slow' });
    expect(xml).toContain('<p:transition spd="slow">');
    expect(xml).toContain('<p:wipe dir="r"/>');
  });

  it('keeps the Morph fallback for older PowerPoint and WPS', () => {
    const xml = buildMorphTransitionXml({ speed: 'slow', option: 'byWord' });
    expect(xml).toContain('xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"');
    expect(xml).toContain('<p:transition spd="slow"><p159:morph option="byWord"/></p:transition>');
    expect(xml).toContain('<mc:Fallback>');
    expect(xml).toContain('<p:fade/>');
  });

  it('inserts the transition before p:timing and never twice', () => {
    const sample = '<p:sld><p:cSld></p:cSld><p:clrMapOvr/><p:timing><p:tnLst/></p:timing></p:sld>';
    const injected = injectTransitionIntoSlideXml(sample, 'fade');
    expect(injected).toContain('<p:transition');
    expect(injected.indexOf('<p:transition')).toBeLessThan(injected.indexOf('<p:timing'));
    expect(injectTransitionIntoSlideXml(injected, 'fade')).toBe(injected);
  });

  it('leaves the slide untouched when the transition is none', () => {
    const sample = '<p:sld><p:cSld></p:cSld></p:sld>';
    expect(injectTransitionIntoSlideXml(sample, 'none')).toBe(sample);
  });

  it('keeps the old morph helper working', () => {
    const sample = '<p:sld><p:cSld></p:cSld></p:sld>';
    const injected = injectMorphIntoSlideXml(sample);
    expect(injected).toContain('p159:morph');
  });

  it('applies the transition to slides 2..N only', async () => {
    const JSZip = (await import('jszip')).default;
    const zip = new JSZip();
    zip.file('ppt/slides/slide1.xml', '<p:sld><p:cSld/></p:sld>');
    zip.file('ppt/slides/slide2.xml', '<p:sld><p:cSld/></p:sld>');
    zip.file('ppt/slides/slide3.xml', '<p:sld><p:cSld/></p:sld>');
    const buffer = await zip.generateAsync({ type: 'nodebuffer' });

    const outBuffer = await applyTransitionsToPptxBuffer(buffer, { kind: 'push' });
    const outZip = await JSZip.loadAsync(outBuffer);
    const first = await outZip.file('ppt/slides/slide1.xml').async('string');
    const second = await outZip.file('ppt/slides/slide2.xml').async('string');
    const third = await outZip.file('ppt/slides/slide3.xml').async('string');
    expect(first).not.toContain('<p:transition');
    expect(second).toContain('<p:push dir="u"/>');
    expect(third).toContain('<p:push dir="u"/>');
  });

  it('writes the morph extension when morph is chosen', async () => {
    const JSZip = (await import('jszip')).default;
    const zip = new JSZip();
    zip.file('ppt/slides/slide1.xml', '<p:sld><p:cSld/></p:sld>');
    zip.file('ppt/slides/slide2.xml', '<p:sld><p:cSld/></p:sld>');
    const buffer = await zip.generateAsync({ type: 'nodebuffer' });

    const outBuffer = await applyTransitionsToPptxBuffer(buffer, { kind: 'morph' });
    const outZip = await JSZip.loadAsync(outBuffer);
    const second = await outZip.file('ppt/slides/slide2.xml').async('string');
    expect(second).toContain('p159:morph');
    expect(second).toContain('<mc:Fallback>');
  });

  it('leaves the buffer alone when no transition is wanted', async () => {
    const JSZip = (await import('jszip')).default;
    const zip = new JSZip();
    zip.file('ppt/slides/slide2.xml', '<p:sld><p:cSld/></p:sld>');
    const buffer = await zip.generateAsync({ type: 'nodebuffer' });
    const outBuffer = await applyTransitionsToPptxBuffer(buffer, { kind: 'none' });
    const outZip = await JSZip.loadAsync(outBuffer);
    const second = await outZip.file('ppt/slides/slide2.xml').async('string');
    expect(second).not.toContain('<p:transition');
  });
});

describe('vector illustrations', () => {
  const RASTER = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';
  const VECTOR = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1200"></svg>', 'utf8').toString('base64')}`;

  it('adds the vector next to the raster and links it from the slide', async () => {
    const JSZip = (await import('jszip')).default;
    const rasterBytes = Buffer.from(RASTER.split(',')[1], 'base64');
    const zip = new JSZip();
    zip.file('ppt/media/image-2-1.jpeg', rasterBytes);
    zip.file('ppt/slides/slide2.xml', '<p:sld><p:cSld><p:pic><a:blip r:embed="rId2"/></p:pic></p:cSld></p:sld>');
    zip.file('ppt/slides/_rels/slide2.xml.rels', '<?xml version="1.0"?><Relationships>'
      + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>'
      + '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image-2-1.jpeg"/>'
      + '</Relationships>');
    const buffer = await zip.generateAsync({ type: 'nodebuffer' });

    const outBuffer = await applyVectorImagesToPptxBuffer(buffer, { [RASTER]: VECTOR });
    const outZip = await JSZip.loadAsync(outBuffer);

    const media = Object.keys(outZip.files).filter((name) => name.endsWith('.svg'));
    expect(media).toEqual(['ppt/media/image-2-1.svg']);

    const slide = await outZip.file('ppt/slides/slide2.xml').async('string');
    expect(slide).toContain('svgBlip');
    expect(slide).toContain('{96DAC541-7B7A-43D3-8B79-37D633B846F1}');

    const rels = await outZip.file('ppt/slides/_rels/slide2.xml.rels').async('string');
    expect(rels).toContain('Target="../media/image-2-1.svg"');
    // The raster fallback stays in place.
    expect(rels).toContain('Target="../media/image-2-1.jpeg"');
  });

  it('adds the vector to a self-closing blip as well', () => {
    const slide = '<p:sld><p:cSld><p:pic><a:blip r:embed="rId2"/></p:pic></p:cSld></p:sld>';
    const updated = injectSvgIntoSlideXml(slide, 'rId5');
    expect(updated).toContain('svgBlip');
    expect(updated).toContain('r:embed="rId5"');
    expect(updated).toContain('</a:blip>');
  });

  it('leaves a slide without a picture alone', () => {
    const slide = '<p:sld><p:cSld/></p:sld>';
    expect(injectSvgIntoSlideXml(slide, 'rId5')).toBeNull();
  });

  it('does nothing when there is no vector for a picture', async () => {
    const JSZip = (await import('jszip')).default;
    const zip = new JSZip();
    zip.file('ppt/slides/slide2.xml', '<p:sld><p:cSld/></p:sld>');
    const buffer = await zip.generateAsync({ type: 'nodebuffer' });
    const outBuffer = await applyVectorImagesToPptxBuffer(buffer, {});
    const outZip = await JSZip.loadAsync(outBuffer);
    expect(Object.keys(outZip.files).filter((name) => name.endsWith('.svg'))).toEqual([]);
  });
});
