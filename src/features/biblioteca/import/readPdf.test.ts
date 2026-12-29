import { describe, expect, it } from 'vitest';

import { type PdfPage, type PdfText, makePdf } from '../../../test/makePdf';
import { imageOnlyPages } from './importModel';
import { readPdf } from './readPdf';

const body = (y: number, text: string): PdfText => ({ x: 72, y, size: 11, text });
/** A page of the book: a running head, the body lines and its number at the foot. */
const page = (number: number, lines: readonly string[], extra: Partial<PdfPage> = {}): PdfPage => ({
  texts: [{ x: 72, y: 800, size: 9, text: `Pragas na horta - ${String(number)}` }, ...lines.map((line, at) => body(700 - at * 14, line)), { x: 290, y: 40, size: 9, text: String(number) }, ...(extra.texts ?? [])],
  images: [{ name: 'Logo', x: 500, y: 790, width: 40, height: 40, pixels: 30 }, ...(extra.images ?? [])],
});
const file = (pdf: Uint8Array) => new Blob([new Uint8Array(pdf)], { type: 'application/pdf' });

describe('readPdf', () => {
  it('cleans the pages and finds chapters in the larger lines', async () => {
    const pdf = makePdf({
      title: 'Pragas: prevenir antes de tratar',
      pages: [
        { texts: [{ x: 72, y: 760, size: 22, text: 'Por que prevenir' }, body(700, 'A planta forte resiste. Uma conti-'), body(686, 'nua forte.')], images: [{ name: 'Logo', x: 500, y: 790, width: 40, height: 40, pixels: 30 }] },
        page(2, ['O texto segue nesta página', 'sem ponto no fim']),
        page(3, ['e termina aqui.'], { texts: [{ x: 72, y: 600, size: 15, text: 'Sinais' }], images: [{ name: 'Folha', x: 72, y: 300, width: 200, height: 150, pixels: 30, rgb: [200, 180, 20] }] }),
        { texts: [], images: [] },
        page(5, [], { texts: [{ x: 72, y: 760, size: 22, text: 'Ácaros:' }, { x: 72, y: 734, size: 22, text: 'o que ver primeiro' }, body(650, 'Pontos claros na folha.'), body(600, 'Outro parágrafo.')] }),
        { images: [{ name: 'Foto', x: 0, y: 0, width: 595, height: 842, pixels: 40 }] },
        page(7, ['Fim.']),
      ],
    });
    const read = await readPdf(file(pdf), 'arquivo');

    expect(read.title).toBe('Pragas: prevenir antes de tratar');
    expect(read.source).toBe('pdf');
    expect(read.chapters.map((chapter) => chapter.title)).toEqual(['Por que prevenir', 'Ácaros: o que ver primeiro']);
    expect(read.chapters[0]?.blocks.map((block) => [block.kind, block.text])).toEqual([
      ['paragraph', 'A planta forte resiste. Uma continua forte.'],
      ['paragraph', 'O texto segue nesta página sem ponto no fim e termina aqui.'],
      ['heading2', 'Sinais'],
      ['image', ''],
    ]);
    expect(read.chapters[1]?.blocks.map((block) => block.kind)).toEqual(['paragraph', 'paragraph', 'image', 'paragraph']);
    expect(read.chapters.map(imageOnlyPages)).toEqual([[], [6]]);
    expect(read.report).toEqual({ blankPages: 1, repeatedLines: 4, pageNumbers: 4, hyphens: 1, repeatedImages: 5 });
  });

  it('takes the chapters from the bookmarks, and the title from the file name without one', async () => {
    const pdf = makePdf({
      outline: [
        { title: 'Primeiro', page: 1 },
        { title: 'Segundo', page: 2 },
      ],
      pages: [
        { texts: [body(760, 'Primeiro'), body(700, 'Texto um.')] },
        { texts: [{ x: 72, y: 760, size: 18, text: 'Segundo' }, { x: 72, y: 720, size: 15, text: 'Parte menor' }, body(700, 'Texto dois.')] },
      ],
    });
    const heard: number[][] = [];
    const read = await readPdf(file(pdf), 'meu arquivo', (at, of) => heard.push([at, of]));
    expect(heard).toEqual([
      [1, 2],
      [2, 2],
    ]);
    expect(read.title).toBe('meu arquivo');
    expect(read.chapters.map((chapter) => [chapter.title, chapter.blocks.map((block) => block.text)])).toEqual([
      ['Primeiro', ['Texto um.']],
      ['Segundo', ['Parte menor', 'Texto dois.']],
    ]);
    expect(read.chapters[1]?.blocks.map((block) => block.kind)).toEqual(['heading3', 'paragraph']);
  });

  it('calls a PDF that is mostly images, or whose text is garbled, scanned: it can only come in as pages', async () => {
    const scanned = makePdf({ pages: [{ texts: [body(700, 'Capa')] }, ...Array.from({ length: 3 }, (_, at) => ({ images: [{ name: `P${String(at)}`, x: 0, y: 0, width: 595, height: 842, pixels: 30, rgb: [at * 40, 0, 0] as const }] }))] });
    const read = await readPdf(file(scanned), 'x');
    expect(read.pdf).toEqual({ kind: 'scanned', pages: 4, parts: null });
    expect(read.chapters).toEqual([]);
    const garbled = makePdf({ pages: [{ texts: [body(700, '!#$%&*+=?@[]{}|~^!#$%&*+')] }] });
    expect((await readPdf(file(garbled), 'x')).pdf).toEqual({ kind: 'scanned', pages: 1, parts: null });
  });

  it('calls a PDF designed when its words sit over its pictures, naming its parts', async () => {
    const art = (at: number) => ({ name: `Arte${String(at)}`, x: 60, y: 300, width: 300, height: 300, pixels: 30, rgb: [at * 30, 90, 40] as const });
    const designed = makePdf({
      pages: [
        { texts: [body(760, 'Módulo 1 - Raízes'), body(740, 'Módulo 2 - Folhas')] },
        { texts: [{ x: 72, y: 800, size: 20, text: 'MÓDULO 1' }, body(400, 'Texto sobre a arte.')], images: [art(1)] },
        { texts: [{ x: 72, y: 800, size: 20, text: 'MÓDULO 2' }, body(400, 'Mais texto sobre a arte.')], images: [art(2)] },
      ],
    });
    const read = await readPdf(file(designed), 'x');
    expect(read.pdf).toEqual({ kind: 'designed', pages: 3, parts: 'os 2 módulos' });
    expect(read.chapters.length).toBeGreaterThan(0);
    // A text with a figure beside its words is not designed.
    const plain = makePdf({ pages: [{ texts: [body(700, 'Um texto.')], images: [{ name: 'Figura', x: 72, y: 300, width: 200, height: 150, pixels: 30 }] }] });
    expect((await readPdf(file(plain), 'x')).pdf).toBeUndefined();
  });

  it('refuses a file pdf.js cannot open', async () => {
    await expect(readPdf(new Blob(['não é um pdf']), 'x')).rejects.toThrow('Não conseguimos abrir este PDF');
  });
});
