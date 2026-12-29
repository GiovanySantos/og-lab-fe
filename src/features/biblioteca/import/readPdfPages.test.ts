import { describe, expect, it } from 'vitest';

import { type PdfText, makePdf } from '../../../test/makePdf';
import { ImportRefusedError } from './importModel';
import { lostFeatures } from './importText';
import { type PageDrawer, pageChapters, pageText, pagesPerChapter, partsOf, readPdfPages } from './readPdfPages';

const body = (y: number, text: string): PdfText => ({ x: 72, y, size: 11, text });
const file = (pdf: Uint8Array) => new Blob([new Uint8Array(pdf)], { type: 'application/pdf' });
/** Draws nothing: each page is a tiny blob that names it. */
const fakeDraw: PageDrawer = (_document, page, side) => Promise.resolve(new Blob([`página ${String(page)} a ${String(side)} px`], { type: 'image/webp' }));

describe('the chapters of a PDF read as pages', () => {
  it('opens a chapter at each part, named as the table of contents names it', () => {
    const pages = [['GUIA DE CULTIVO'], ['SUMÁRIO', 'Módulo 1 - Fundamentos da Cannabis', 'Módulo 2 – Ambiente'], ['MÓDULO 1', '5', 'Origem'], ['texto'], ['MÓDULO 2'], ['RECURSOS - MÓDULO 2'], ['Unidade 3']];
    expect(partsOf(pages)).toEqual({
      chapters: [
        { title: 'Módulo 1 · Fundamentos da Cannabis', start: 3 },
        { title: 'Módulo 2 · Ambiente', start: 5 },
        { title: 'Unidade 3', start: 7 },
      ],
      label: 'os 3 módulos',
    });
    expect(pageChapters(pages, [{ title: 'Ignorado', start: 1 }])).toEqual([
      { title: 'Início', start: 1 },
      { title: 'Módulo 1 · Fundamentos da Cannabis', start: 3 },
      { title: 'Módulo 2 · Ambiente', start: 5 },
      { title: 'Unidade 3', start: 7 },
    ]);
  });

  it('counts a part once, names it without a table of contents, and calls the parts by their word', () => {
    expect(partsOf([['Capítulo IV'], ['capítulo iv'], ['CAPÍTULO V']])).toEqual({
      chapters: [
        { title: 'Capítulo IV', start: 1 },
        { title: 'Capítulo V', start: 3 },
      ],
      label: 'os 2 capítulos',
    });
    expect(partsOf([['Lição 1'], ['Lição 2']])?.label).toBe('os 2 lições');
    expect(partsOf([['MÓDULO 1'], ['nada']])).toBeNull();
  });

  it('falls back to the bookmarks, then to every 20 pages', () => {
    expect(pageChapters([[], [], []], [{ title: 'Dois', start: 2 }, { title: 'Um', start: 1 }])).toEqual([
      { title: 'Um', start: 1 },
      { title: 'Dois', start: 2 },
    ]);
    const many = Array.from({ length: pagesPerChapter * 2 + 1 }, () => []);
    expect(pageChapters(many, [])).toEqual([
      { title: 'Páginas 1 a 20', start: 1 },
      { title: 'Páginas 21 a 40', start: 21 },
      { title: 'Página 41', start: 41 },
    ]);
    expect(pageChapters([], [])).toEqual([]);
  });

  it('keeps a page’s words one line per line, within a block’s 20,000 characters', () => {
    expect(pageText([' MÓDULO 1', 'Texto\u200b da\tpágina '])).toBe('MÓDULO 1\nTexto da página');
    expect(Array.from(pageText(['a'.repeat(20_010)]))).toHaveLength(20_000);
  });

  it('says what the readers lose, by the kind of PDF', () => {
    expect(lostFeatures('designed')).toHaveLength(2);
    expect(lostFeatures('scanned').slice(0, 2)).toEqual(['buscar palavras', 'ouvir em áudio']);
  });
});

describe('readPdfPages', () => {
  const guide = makePdf({
    title: 'O Guia',
    pages: [
      { texts: [body(700, 'Módulo 1 - Raízes'), body(680, 'Módulo 2 - Folhas')] },
      { texts: [{ x: 72, y: 800, size: 20, text: 'MÓDULO 1' }, body(700, 'As raízes crescem.'), body(686, 'No escuro.')] },
      { texts: [body(700, 'Mais raízes.')] },
      { texts: [{ x: 72, y: 800, size: 20, text: 'MÓDULO 2' }] },
    ],
  });

  it('draws each page, keeps its words and opens the chapters at its parts', async () => {
    const heard: number[][] = [];
    const read = await readPdfPages(file(guide), 'arquivo', true, (page, pages) => heard.push([page, pages]), fakeDraw);

    expect(heard).toEqual([
      [1, 4],
      [2, 4],
      [3, 4],
      [4, 4],
    ]);
    expect(read.title).toBe('O Guia');
    expect(read.source).toBe('pdf');
    expect(read.chapters.map((chapter) => [chapter.title, chapter.blocks.length])).toEqual([
      ['Início', 1],
      ['Módulo 1 · Raízes', 2],
      ['Módulo 2 · Folhas', 1],
    ]);
    const [page] = read.chapters[1]?.blocks ?? [];
    expect(page?.kind).toBe('page');
    expect(page?.text).toBe('MÓDULO 1\nAs raízes crescem.\nNo escuro.');
    expect(await page?.image?.text()).toBe('página 2 a 2048 px');
  });

  it('keeps no words for a scanned PDF, and takes the file name and the bookmarks without parts', async () => {
    const scanned = makePdf({ outline: [{ title: 'Segunda', page: 2 }], pages: [{ texts: [body(700, 'Capa')] }, { texts: [body(700, 'Quase nada')] }] });
    const read = await readPdfPages(file(scanned), 'meu arquivo', false, undefined, fakeDraw);

    expect(read.title).toBe('meu arquivo');
    expect(read.chapters.map((chapter) => chapter.title)).toEqual(['Início', 'Segunda']);
    expect(read.chapters.flatMap((chapter) => chapter.blocks.map((block) => block.text))).toEqual(['', '']);
  });

  it('refuses a PDF over 300 pages before drawing any, and one pdf.js cannot open', async () => {
    let drawn = 0;
    const long = makePdf({ pages: Array.from({ length: 301 }, () => ({})) });
    const counting: PageDrawer = (...args) => {
      drawn += 1;
      return fakeDraw(...args);
    };

    await expect(readPdfPages(file(long), 'x', true, undefined, counting)).rejects.toThrow('tem 301 páginas');
    expect(drawn).toBe(0);
    await expect(readPdfPages(new Blob(['não é um pdf']), 'x', true, undefined, fakeDraw)).rejects.toBeInstanceOf(ImportRefusedError);
  });
});
