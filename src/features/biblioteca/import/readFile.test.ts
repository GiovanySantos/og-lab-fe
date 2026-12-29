import { describe, expect, it } from 'vitest';

import { makePdf } from '../../../test/makePdf';
import { makeZip } from '../../../test/makeZip';
import { fileLimitOf } from './importModel';
import { formatOf, readImportFile, titleOfName } from './readFile';

const named = (parts: BlobPart[], name: string) => new File(parts, name);

describe('readImportFile', () => {
  it('reads each format by its extension', async () => {
    const pdf = makePdf({ pages: [{ texts: [{ x: 72, y: 700, size: 11, text: 'No PDF.' }] }] });
    expect((await readImportFile(named([new Uint8Array(pdf)], 'livro.PDF'))).source).toBe('pdf');
    const docx = makeZip({ 'word/document.xml': '<w:document><w:body><w:p><w:r><w:t>No DOCX.</w:t></w:r></w:p></w:body></w:document>' });
    expect((await readImportFile(named([new Uint8Array(docx)], 'a.docx'))).source).toBe('docx');
    const epub = makeZip({
      'META-INF/container.xml': '<container><rootfile full-path="c.opf"/></container>',
      'c.opf': '<package><manifest><item id="a" href="a.xhtml"/></manifest><spine><itemref idref="a"/></spine></package>',
      'a.xhtml': '<html><body><p>No EPUB.</p></body></html>',
    });
    expect((await readImportFile(named([new Uint8Array(epub)], 'a.epub'))).source).toBe('epub');
    expect((await readImportFile(named(['texto'], 'notas_de_aula.txt'))).title).toBe('notas de aula');
    expect((await readImportFile(named(['# Um\ntexto'], 'a.markdown'))).source).toBe('md');
  });

  it('refuses another format, an empty file and one over the device\'s limit', async () => {
    await expect(readImportFile(named(['x'], 'a.odt'))).rejects.toThrow('só PDF, EPUB, DOCX, TXT e Markdown');
    await expect(readImportFile(named([], 'a.txt'))).rejects.toThrow('vazio');
    const big = named(['x'], 'a.txt');
    Object.defineProperty(big, 'size', { value: 50 * 1024 * 1024 + 1 });
    await expect(readImportFile(big)).rejects.toThrow('O arquivo passa de 50 MB. Divida-o e envie em partes. No computador, o limite é 200 MB.');
    const huge = named(['x'], 'a.txt');
    Object.defineProperty(huge, 'size', { value: 200 * 1024 * 1024 + 1 });
    await expect(readImportFile(huge, fileLimitOf(true))).rejects.toThrow(/^O arquivo passa de 200 MB\. Divida-o e envie em partes\.$/);
  });

  it('reads a file of 80 MB on a computer', async () => {
    const handout = named(['texto'], 'apostila.txt');
    Object.defineProperty(handout, 'size', { value: 80 * 1024 * 1024 });
    expect((await readImportFile(handout, fileLimitOf(true))).title).toBe('apostila');
    await expect(readImportFile(handout, fileLimitOf(false))).rejects.toThrow('50 MB');
  });
});

describe('names', () => {
  it('reads the format and a title from a file name', () => {
    expect(formatOf('a.MD')).toBe('md');
    expect(formatOf('semextensao')).toBeNull();
    expect(titleOfName('.txt')).toBe('Texto sem título');
  });
});
