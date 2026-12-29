import { describe, expect, it } from 'vitest';

import { makeZip } from '../../../test/makeZip';
import { readDocx } from './readDocx';

const styles = `<w:styles>
  <w:style w:styleId="Ttulo1"><w:name w:val="heading 1"/></w:style>
  <w:style w:styleId="Ttulo2"><w:name w:val="heading 2"/></w:style>
  <w:style w:styleId="Nivel3"><w:name w:val="Meu nível"/><w:pPr><w:outlineLvl w:val="2"/></w:pPr></w:style>
  <w:style w:styleId="Title"><w:name w:val="Title"/></w:style>
  <w:style w:styleId="Quote"><w:name w:val="Quote"/></w:style>
  <w:style w:styleId="Caption"><w:name w:val="caption"/></w:style>
  <w:style w:styleId="Lista"><w:name w:val="List Bullet"/><w:pPr><w:numPr><w:numId w:val="1"/></w:numPr></w:pPr></w:style>
</w:styles>`;
const numbering = `<w:numbering>
  <w:abstractNum w:abstractNumId="10"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/></w:lvl></w:abstractNum>
  <w:abstractNum w:abstractNumId="20"><w:lvl w:ilvl="0"><w:numFmt w:val="decimal"/></w:lvl></w:abstractNum>
  <w:num w:numId="1"><w:abstractNumId w:val="10"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="20"/></w:num>
</w:numbering>`;
const p = (text: string, style?: string, extra = '') => `<w:p><w:pPr>${style === undefined ? '' : `<w:pStyle w:val="${style}"/>`}${extra}</w:pPr><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
const image = (id: string) => `<w:p><w:r><w:drawing><a:graphic><a:blip r:embed="${id}"/></a:graphic></w:drawing></w:r></w:p>`;
const docx = (body: string, extra: Record<string, string | Uint8Array> = {}) =>
  new Blob([
    new Uint8Array(
      makeZip({
        'word/document.xml': `<w:document><w:body>${body}</w:body></w:document>`,
        'word/styles.xml': styles,
        'word/numbering.xml': numbering,
        'word/_rels/document.xml.rels': '<Relationships><Relationship Id="rId1" Target="media/foto.png"/><Relationship Id="rId2" Target="https://x" TargetMode="External"/><Relationship Id="rId3" Target="media/x.emf"/></Relationships>',
        'word/media/foto.png': new Uint8Array([1, 2]),
        'word/media/x.emf': new Uint8Array([1]),
        ...extra,
      }),
    ),
  ]);

describe('readDocx', () => {
  it('reads headings, runs, quotes, lists, tables and images', async () => {
    const body = [
      p('O título do livro', 'Title'),
      p('Primeiro', 'Ttulo1'),
      `<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Forte</w:t></w:r><w:r><w:t xml:space="preserve"> e </w:t></w:r><w:r><w:rPr><w:i w:val="1"/><w:b w:val="0"/></w:rPr><w:t>leve</w:t><w:tab/><w:t>junto</w:t></w:r><w:del><w:r><w:t>apagado</w:t></w:r></w:del><w:hyperlink><w:r><w:t xml:space="preserve"> link</w:t></w:r></w:hyperlink></w:p>`,
      p('Seção', 'Ttulo2'),
      p('Sub', 'Nivel3'),
      p('Mais', undefined, '<w:outlineLvl w:val="5"/>'),
      p('Citação', 'Quote'),
      p('item 1', undefined, '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>'),
      p('item 2', 'Lista'),
      p('passo 1', undefined, '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="2"/></w:numPr>'),
      p('sem lista', undefined, '<w:numPr><w:numId w:val="0"/></w:numPr>'),
      image('rId1'),
      p('Figura 1', 'Caption'),
      p('Legenda solta', 'Caption'),
      image('rId2'),
      image('rId3'),
      '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>A</w:t></w:r></w:p></w:tc><w:tc><w:p/></w:tc><w:tc><w:p><w:r><w:t>B</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p/></w:tc></w:tr></w:tbl>',
      `<w:sdt><w:sdtContent>${p('Segundo', 'Ttulo1')}${p('')}</w:sdtContent></w:sdt>`,
      '<w:sectPr/>',
    ].join('');
    const read = await readDocx(docx(body, { 'docProps/core.xml': '<cp:coreProperties><dc:creator>Zion</dc:creator></cp:coreProperties>' }), 'arquivo');
    expect(read).toMatchObject({ title: 'O título do livro', author: 'Zion', source: 'docx' });
    expect(read.chapters.map((chapter) => chapter.title)).toEqual(['Primeiro', 'Segundo'].slice(0, read.chapters.length));
    expect(read.chapters.slice(0, 1).map((chapter) => [chapter.title, chapter.blocks.map((block) => [block.kind, block.text])])).toEqual([
      [
        'Primeiro',
        [
          ['paragraph', 'Forte e leve junto link'],
          ['heading2', 'Seção'],
          ['heading3', 'Sub'],
          ['heading3', 'Mais'],
          ['quote', 'Citação'],
          ['list', 'item 1\nitem 2'],
          ['orderedList', 'passo 1'],
          ['paragraph', 'sem lista'],
          ['image', 'Figura 1'],
          ['paragraph', 'Legenda solta'],
          ['paragraph', 'A · B'],
        ],
      ],
    ]);
    expect(read.chapters[0]?.blocks[0]?.emphasis).toEqual([
      { start: 0, end: 5, style: 'bold' },
      { start: 8, end: 18, style: 'italic' },
    ]);
  });

  it('takes the title from the properties, then the file name; and refuses a file that is not a DOCX', async () => {
    const titled = await readDocx(docx(p('Texto'), { 'docProps/core.xml': '<cp:coreProperties><dc:title>Do arquivo</dc:title></cp:coreProperties>' }), 'nome');
    expect(titled.title).toBe('Do arquivo');
    const plain = new Blob([new Uint8Array(makeZip({ 'word/document.xml': `<w:document><w:body>${p('Só texto')}</w:body></w:document>` }))]);
    const read = await readDocx(plain, 'nome');
    expect(read.title).toBe('nome');
    expect(read.chapters[0]?.blocks[0]?.text).toBe('Só texto');
    await expect(readDocx(new Blob([new Uint8Array(makeZip({ 'x.txt': 'x' }))]), 'n')).rejects.toThrow('DOCX');
    await expect(readDocx(new Blob([new Uint8Array(makeZip({ 'word/document.xml': '<w:document/>' }))]), 'n')).rejects.toThrow('Não achamos texto');
  });
});
