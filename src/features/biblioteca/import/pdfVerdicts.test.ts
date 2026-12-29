import { describe, expect, it } from 'vitest';

import { type PdfImage, type PdfPage, type PdfText, makePdf } from '../../../test/makePdf';
import { readPdf } from './readPdf';

/**
 * The PDF kinds the Professors send, built page by page, with the verdict each must get: none for a
 * text the app splits, `designed` or `scanned` for one that comes in as pages. A new rule must keep
 * every row; a PDF the app misjudges in use becomes a new row here.
 */
const PAGES = 6;
const words = ['raiz', 'folha', 'caule', 'luz', 'água', 'substrato', 'vaso', 'poda', 'rega', 'colheita', 'semente', 'flor'];
/** A line of words of its own for each page and line, so no line repeats as a running head does. */
const line = (page: number, at: number) => Array.from({ length: 8 }, (_, k) => words[(page * 7 + at * 3 + k * 5) % words.length]).join(' ');
const lines = (page: number, top: number, count = 10): PdfText[] => Array.from({ length: count }, (_, at) => ({ x: 72, y: top - at * 14, size: 11, text: line(page, at) }));
const photo = (name: string, at: number, place: Omit<PdfImage, 'name' | 'pixels' | 'rgb'>): PdfImage => ({ name, pixels: 30, rgb: [(at * 37) % 256, (at * 71) % 256, 90], ...place });
const fullPage = { x: 0, y: 0, width: 595, height: 842 };
const book = (page: (at: number) => PdfPage) => makePdf({ pages: Array.from({ length: PAGES }, (_, at) => page(at)) });

const kinds: readonly (readonly [string, Uint8Array, 'designed' | 'scanned' | undefined])[] = [
  ['a text with no pictures', book((at) => ({ texts: lines(at, 760, 40) })), undefined],
  ['a book with a figure below its words', book((at) => ({ texts: lines(at, 760), images: [photo(`F${String(at)}`, at, { x: 72, y: 200, width: 300, height: 200 })] })), undefined],
  ['slides with a picture beside the words', book((at) => ({ texts: lines(at, 760).map((text) => ({ ...text, x: 40 })), images: [photo(`F${String(at)}`, at, { x: 320, y: 300, width: 250, height: 250 })] })), undefined],
  ['a designed book with the same paper texture on every page', book((at) => ({ texts: lines(at, 760, 40), images: [photo('Papel', 0, fullPage)] })), undefined],
  ['a texture on three pages', book((at) => ({ texts: lines(at, 760, 40), images: at < 3 ? [photo('Papel', 0, fullPage)] : [] })), undefined],
  ['captions set over the photos', book((at) => ({ texts: lines(at, 300, 3), images: [photo(`F${String(at)}`, at, { x: 60, y: 100, width: 400, height: 400 })] })), 'designed'],
  ['slides over a photo of their own, two sharing one', book((at) => ({ texts: lines(at, 760), images: [photo(`F${String(Math.min(at, 4))}`, Math.min(at, 4), fullPage)] })), 'designed'],
  ['a scan with its recognized text over each page', book((at) => ({ texts: lines(at, 760, 40), images: [photo(`Scan${String(at)}`, at, fullPage)] })), 'designed'],
  ['a scan whose texture sits under its photo', book((at) => ({ texts: lines(at, 760, 40), images: [photo('Papel', 0, fullPage), photo(`Scan${String(at)}`, at + 1, fullPage)] })), undefined],
  ['a scan with no text', book((at) => ({ images: [photo(`Scan${String(at)}`, at, fullPage)] })), 'scanned'],
  ['a text whose font came out garbled', book(() => ({ texts: [{ x: 72, y: 700, size: 11, text: '!#$%&*+=?@[]{}|~^!#$%&*+' }] })), 'scanned'],
];

describe('the verdict on each kind of PDF', () => {
  it.each(kinds)('%s', async (_, pdf, verdict) => {
    const read = await readPdf(new Blob([new Uint8Array(pdf)], { type: 'application/pdf' }), 'x');
    expect(read.pdf?.kind).toBe(verdict);
  });
});
