import { describe, it, expect } from 'vitest';
import {
  buildMorphTransitionXml,
  injectMorphIntoSlideXml,
  applyMorphToPptxBuffer
} from '../src/main/pptx-morph.js';

describe('Office 365 Morph OOXML support', () => {
  it('builds standards-compliant mc:AlternateContent with p159:morph and fade fallback', () => {
    const xml = buildMorphTransitionXml({ speed: 'slow', option: 'byWord' });
    expect(xml).toContain('xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"');
    expect(xml).toContain('xmlns:p159="http://schemas.microsoft.com/office/powerpoint/2015/09/main"');
    expect(xml).toContain('<p:transition spd="slow"><p159:morph option="byWord"/></p:transition>');
    expect(xml).toContain('<mc:Fallback><p:transition spd="med"'.replace('med', 'slow'));
    expect(xml).toContain('<p:fade/>');
  });

  it('injects Morph transition before p:timing or </p:sld> without duplicating', () => {
    const sample = '<p:sld><p:cSld></p:cSld><p:clrMapOvr/><p:timing><p:tnLst/></p:timing></p:sld>';
    const injected = injectMorphIntoSlideXml(sample);
    expect(injected.indexOf('p159:morph')).toBeGreaterThan(-1);
    expect(injected.indexOf('p159:morph')).toBeLessThan(injected.indexOf('<p:timing'));
    expect(injectMorphIntoSlideXml(injected)).toBe(injected);
  });

  it('applies Morph only to slides 2..N in a real pptx zip buffer', async () => {
    const JSZip = (await import('jszip')).default;
    const zip = new JSZip();
    zip.file('ppt/slides/slide1.xml', '<p:sld><p:cSld/></p:sld>');
    zip.file('ppt/slides/slide2.xml', '<p:sld><p:cSld/></p:sld>');
    zip.file('ppt/slides/slide3.xml', '<p:sld><p:cSld/></p:sld>');
    const buf = await zip.generateAsync({ type: 'nodebuffer' });

    const outBuf = await applyMorphToPptxBuffer(buf, { enabled: true });
    const outZip = await JSZip.loadAsync(outBuf);
    const s1 = await outZip.file('ppt/slides/slide1.xml').async('string');
    const s2 = await outZip.file('ppt/slides/slide2.xml').async('string');
    const s3 = await outZip.file('ppt/slides/slide3.xml').async('string');
    expect(s1).not.toContain('p159:morph');
    expect(s2).toContain('<p159:morph option="byObject"/>');
    expect(s3).toContain('<p159:morph option="byObject"/>');
  });
});
