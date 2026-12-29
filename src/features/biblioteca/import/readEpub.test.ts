import { describe, expect, it } from 'vitest';

import { makeZip } from '../../../test/makeZip';
import { readEpub, resolvePath } from './readEpub';

const container = '<?xml version="1.0"?><container><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>';
const opf = (spine: string, items = '') => `<?xml version="1.0"?><package><metadata><dc:title>Solo vivo</dc:title><dc:creator>Zion</dc:creator></metadata><manifest>
  <item id="nav" href="nav.xhtml" properties="nav"/><item id="c1" href="text/c1.xhtml"/><item id="c2" href="text/c%202.xhtml"/><item id="cover" href="cover.xhtml"/>${items}</manifest><spine>${spine}</spine></package>`;
const page = (body: string) => `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>x</title></head><body>${body}</body></html>`;

describe('readEpub', () => {
  it('reads the spine in order, with its chapters, images and metadata', () => {
    const epub = makeZip({
      'META-INF/container.xml': container,
      'OEBPS/content.opf': opf('<itemref idref="nav"/><itemref idref="cover" linear="no"/><itemref idref="c1"/><itemref idref="c2"/><itemref idref="missing"/>'),
      'OEBPS/nav.xhtml': page('<p>Sumário</p>'),
      'OEBPS/text/c1.xhtml': page('<h1>Solo é vida</h1><p>Primeiro.</p><img src="../img/folha.png" alt="Folha"/><img src="../img/logo.svg"/><img src="../img/falta.jpg"/>'),
      'OEBPS/text/c 2.xhtml': page('<h1>Compostagem</h1><h2>Começo</h2><p>Segundo.</p>'),
      'OEBPS/img/folha.png': new Uint8Array([1, 2, 3]),
      'OEBPS/img/logo.svg': '<svg/>',
    });
    const read = readEpub(epub, 'arquivo');
    expect(read).toMatchObject({ title: 'Solo vivo', author: 'Zion', source: 'epub' });
    expect(read.chapters.map((chapter) => [chapter.title, chapter.blocks.map((block) => [block.kind, block.text])])).toEqual([
      ['Solo é vida', [['paragraph', 'Primeiro.'], ['image', 'Folha']]],
      ['Compostagem', [['heading2', 'Começo'], ['paragraph', 'Segundo.']]],
    ]);
    expect(read.chapters[0]?.blocks[1]?.image?.type).toBe('image/png');
  });

  it('names the chapters of a book with no headings by their order, and takes the file name for a missing title', () => {
    const epub = makeZip({
      'META-INF/container.xml': container,
      'OEBPS/content.opf': opf('<itemref idref="c1"/><itemref idref="cover"/><itemref idref="c2"/>').replace('<dc:title>Solo vivo</dc:title>', ''),
      'OEBPS/text/c1.xhtml': page('<p>Um.</p>'),
      'OEBPS/cover.xhtml': page(''),
      'OEBPS/text/c 2.xhtml': '<p>Dois, sem body.</p>',
    });
    const read = readEpub(epub, 'arquivo');
    expect(read.title).toBe('arquivo');
    expect(read.chapters.map((chapter) => chapter.title)).toEqual(['Capítulo 1', 'Capítulo 2']);
  });

  it('refuses a book with DRM, a broken one, and one with nothing to read', () => {
    expect(() => readEpub(makeZip({ 'META-INF/encryption.xml': '<encryption><EncryptedData/></encryption>' }), 'x')).toThrow('DRM');
    expect(() => readEpub(makeZip({ 'META-INF/encryption.xml': '<encryption/>' }), 'x')).toThrow('Não conseguimos ler este EPUB');
    expect(() => readEpub(makeZip({ 'META-INF/container.xml': container }), 'x')).toThrow('Não conseguimos ler este EPUB');
    expect(() => readEpub(makeZip({ 'META-INF/container.xml': container, 'OEBPS/content.opf': opf('') }), 'x')).toThrow('Não conseguimos ler este EPUB');
    expect(() => readEpub(new Uint8Array([1, 2, 3]), 'x')).toThrow('danificado');
  });
});

describe('resolvePath', () => {
  it('resolves relative paths, escapes and fragments', () => {
    expect(resolvePath('OEBPS/text/c1.xhtml', '../img/a%20b.png#x')).toBe('OEBPS/img/a b.png');
    expect(resolvePath('c.opf', './t/./c.xhtml')).toBe('t/c.xhtml');
    expect(resolvePath('a/b.xhtml', 'bad%zz.png')).toBe('a/bad%zz.png');
  });
});
