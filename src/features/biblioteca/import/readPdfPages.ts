import { extractOutline, extractTextItems, getDocumentProxy, getMeta, renderPageAsImage } from 'unpdf';

/** The document pdf.js opened, as unpdf hands it over. */
type PDFDocumentProxy = Awaited<ReturnType<typeof getDocumentProxy>>;

import { mediaLimits } from '../../media/api/mediaContract';
import { type DraftBlock, type DraftChapter, type ImportedText, ImportRefusedError, cleanText, emptyReport, importLimits, tidy } from './importModel';
import { linesOf } from './pdfLayout';

/*
 * A designed or scanned PDF as pages (owner, 2026-12-29: «Cada página vira uma imagem»): each
 * page drawn on the device as an image, as it looks in the file, and the words read from it kept
 * beside it, hidden, for the search, the reading time and the audio (library v1, «Block», type
 * `page`). The PDF itself never leaves the device; each page goes through media v1, which drops
 * every metadata.
 */

/** Draws one page of the document as an image, its long side `side` pixels. */
export type PageDrawer = (document: PDFDocumentProxy, page: number, side: number) => Promise<Blob>;

/** The browser's drawing, with pdf.js on a canvas, as WebP, or JPEG where the browser cannot write WebP. */
export const drawPage: PageDrawer = async (document, page, side) => {
  const { width, height } = (await document.getPage(page)).getViewport({ scale: 1 });
  const scale = side / Math.max(width, height);
  try {
    return new Blob([new Uint8Array(await renderPageAsImage(document, page, { scale, format: 'webp', quality: 0.9 }))], { type: 'image/webp' });
  } catch {
    // A browser that cannot write WebP (Safari) writes JPEG.
    return new Blob([new Uint8Array(await renderPageAsImage(document, page, { scale, format: 'jpeg', quality: 0.9 }))], { type: 'image/jpeg' });
  }
};

/** «MÓDULO 1», «Capítulo 2», «Unidade IV», «Parte 3»: a line that opens a part of the file, alone on it. */
const partLine = /^(m[óo]dulo|cap[íi]tulo|unidade|parte|aula|lição|licao)\s+(\d{1,3}|[ivxlc]{1,7})$/iu;

/** The same, followed by its name, as a table of contents writes it: «Módulo 1 - Fundamentos». */
const namedPart = /^(m[óo]dulo|cap[íi]tulo|unidade|parte|aula|lição|licao)\s+(\d{1,3}|[ivxlc]{1,7})\s*[-–—:.]\s*(.+)$/iu;

/** A chapter of pages: its title and its first page, counted from 1. */
export interface PageChapter {
  readonly title: string;
  readonly start: number;
}

/** How many pages a chapter holds when the file says nothing of its parts. */
export const pagesPerChapter = 20;

const capitalized = (word: string) => word.charAt(0).toLocaleUpperCase('pt-BR') + word.slice(1).toLocaleLowerCase('pt-BR');
const partKey = (word: string, number: string) => `${word.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/\p{M}/gu, '')} ${number.toLocaleLowerCase('pt-BR')}`;

const plurals: Readonly<Record<string, string>> = { modulo: 'módulos', capitulo: 'capítulos', unidade: 'unidades', parte: 'partes', aula: 'aulas', licao: 'lições' };

/**
 * The parts of a PDF, at least two: each page that opens one with a line of its own («MÓDULO
 * 1»), named as the table of contents names it, and what they are called («os 5 módulos»).
 */
export function partsOf(pages: readonly (readonly string[])[]): { readonly chapters: PageChapter[]; readonly label: string } | null {
  const names = new Map<string, string>();
  for (const line of pages.flat()) {
    const named = namedPart.exec(line);
    if (named !== null) {
      const [, word = '', number = '', name = ''] = named;
      const key = partKey(word, number);
      if (!names.has(key)) {
        names.set(key, `${capitalized(word)} ${number.toLocaleUpperCase('pt-BR')} · ${tidy(name)}`);
      }
    }
  }
  const parts: PageChapter[] = [];
  const seen = new Set<string>();
  pages.forEach((lines, index) => {
    for (const line of lines) {
      const part = partLine.exec(line);
      if (part !== null) {
        const [, word = '', number = ''] = part;
        const key = partKey(word, number);
        if (!seen.has(key)) {
          seen.add(key);
          parts.push({ title: names.get(key) ?? `${capitalized(word)} ${number.toLocaleUpperCase('pt-BR')}`, start: index + 1 });
        }
        break;
      }
    }
  });
  const [first] = parts;
  if (parts.length < 2 || first === undefined) {
    return null;
  }
  const word = (/^\S+/u.exec(first.title)?.[0] ?? '').toLocaleLowerCase('pt-BR').normalize('NFD').replace(/\p{M}/gu, '');
  return { chapters: parts, label: `os ${String(parts.length)} ${plurals[word] ?? 'capítulos'}` };
}

/**
 * Where the chapters of a PDF's pages start: at its parts (`partsOf`); else at the bookmarks;
 * else every 20 pages. The pages before the first part are «Início».
 */
export function pageChapters(pages: readonly (readonly string[])[], bookmarks: readonly PageChapter[]): PageChapter[] {
  const parts = partsOf(pages);
  let starts: PageChapter[];
  if (parts !== null) {
    starts = parts.chapters;
  } else if (bookmarks.length > 0) {
    starts = [...bookmarks].sort((a, b) => a.start - b.start);
  } else {
    starts = Array.from({ length: Math.ceil(pages.length / pagesPerChapter) }, (_, at) => {
      const first = at * pagesPerChapter + 1;
      const last = Math.min(pages.length, first + pagesPerChapter - 1);
      return { title: first === last ? `Página ${String(first)}` : `Páginas ${String(first)} a ${String(last)}`, start: first };
    });
  }
  const first = starts[0];
  return first !== undefined && first.start > 1 ? [{ title: 'Início', start: 1 }, ...starts] : starts;
}

/** A page's words as its block keeps them: one line per line, at most the block's 20,000 characters. */
export function pageText(lines: readonly string[]): string {
  return Array.from(cleanText(lines.join('\n')).trim()).slice(0, 20_000).join('').trim();
}

/**
 * Reads a PDF as pages: each drawn as an image and, unless `withText` is false (a scanned or
 * garbled PDF), with the words read from it. `onPage` hears each page drawn. Over the 300 images
 * of a text, the file is refused before any page is drawn.
 */
export async function readPdfPages(
  file: Blob,
  fileTitle: string,
  withText: boolean,
  onPage: (page: number, pages: number) => void = () => undefined,
  draw: PageDrawer = drawPage,
): Promise<ImportedText> {
  let document: PDFDocumentProxy;
  try {
    document = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()), { isOffscreenCanvasSupported: false, isImageDecoderSupported: false, disableFontFace: true, useWasm: false });
  } catch {
    throw new ImportRefusedError('Não conseguimos abrir este PDF. Ele pode estar protegido por senha ou danificado.');
  }
  try {
    if (document.numPages > importLimits.images) {
      throw new ImportRefusedError(
        `Este PDF tem ${document.numPages.toLocaleString('pt-BR')} páginas, e a Biblioteca guarda até ${String(importLimits.images)} por texto. Divida o arquivo e envie em partes.`,
      );
    }
    const { items } = await extractTextItems(document);
    const lines = items.map((runs) => linesOf(runs).map((line) => line.text).filter((line) => line !== ''));
    const outline = await extractOutline(document);
    const bookmarks = outline.flatMap((item) => (item.targetPageNumber === null || tidy(item.title) === '' ? [] : [{ title: tidy(item.title), start: item.targetPageNumber }]));
    const starts = pageChapters(lines, bookmarks);
    const blocks: DraftBlock[] = [];
    for (let page = 1; page <= document.numPages; page += 1) {
      const image = await draw(document, page, mediaLimits.reduceTo.library);
      blocks.push({ kind: 'page', text: withText ? pageText(lines[page - 1] ?? []) : '', emphasis: [], image });
      onPage(page, document.numPages);
    }
    const chapters: DraftChapter[] = starts.map((chapter, at) => ({ title: Array.from(chapter.title).slice(0, 200).join('').trim(), blocks: blocks.slice(chapter.start - 1, (starts[at + 1]?.start ?? blocks.length + 1) - 1) }));
    const { info } = await getMeta(document);
    const title = tidy(info.Title ?? '') || fileTitle;
    return { title, author: tidy(info.Author ?? ''), source: 'pdf', chapters: chapters.filter((chapter) => chapter.blocks.length > 0), report: emptyReport };
  } finally {
    await document.cleanup();
  }
}
