import type { Emphasis, TextSource } from '../api/libraryContract';
import { libraryLimits } from '../api/libraryContract';
import type { BlockKind } from '../libraryText';

/*
 * A file a Professor sends is read on their device (the plan's phase 4) into this model: the
 * chapters and blocks the library keeps, its images still as bytes on the device. Nothing of
 * the file reaches og-lab-be but what «Publicar» or «Salvar rascunho» sends through library
 * v1's routes, and each image through media v1 (`use=library`).
 */

/** A block read from a file: what a library block holds, with an image's bytes. */
/**
 * Words as the contract takes them: NFC, a tab as a space, and no other control or format
 * character but the line feed (a pasted zero-width space, a carriage return).
 */
export function cleanText(value: string): string {
  return Array.from(value.normalize('NFC').replace(/\r\n?/g, '\n').replace(/\t/g, ' '))
    .filter((char) => char === '\n' || !/[\p{Cc}\p{Cf}]/u.test(char))
    .join('');
}

export interface DraftBlock {
  readonly kind: BlockKind;
  /** The block's text (a list's items one per line, an image's caption). */
  readonly text: string;
  readonly emphasis: readonly Emphasis[];
  /** The image's bytes, for an `image` block only. */
  readonly image: Blob | null;
  /** For an image that was a whole PDF page with no text: that page, counted from 1. */
  readonly wholePage?: number;
}

export interface DraftChapter {
  readonly title: string;
  readonly blocks: readonly DraftBlock[];
}

/** The PDF pages that were only an image, kept as images in this chapter. */
export function imageOnlyPages(chapter: DraftChapter): number[] {
  return [...new Set(chapter.blocks.flatMap((block) => block.wholePage ?? []))];
}

/** What the cleanup took out, for «O que entrou». */
export interface CleanupReport {
  readonly blankPages: number;
  readonly repeatedLines: number;
  readonly pageNumbers: number;
  readonly hyphens: number;
  readonly repeatedImages: number;
}

export const emptyReport: CleanupReport = { blankPages: 0, repeatedLines: 0, pageNumbers: 0, hyphens: 0, repeatedImages: 0 };

export interface ImportedText {
  /** The file's own title, when it says one, for the form's «Título». */
  readonly title: string;
  /** The file's own author, when it says one. */
  readonly author: string;
  readonly source: Exclude<TextSource, 'app'>;
  readonly chapters: readonly DraftChapter[];
  readonly report: CleanupReport;
  /** For a PDF the app does not recommend reading as text; absent for any other file. */
  readonly pdf?: PdfVerdict;
}

/** The whole text's limits (library v1, reading 6): over them, the file is refused. */
export const importLimits = {
  /**
   * A file read on the device, in bytes: 50 MB on a phone or tablet, 200 MB on a computer, whose
   * memory reads a long handout (owner, 2026-12-29; docs/decisions/2026-12-29-library-file-size.md).
   */
  fileBytes: { phone: 50 * 1024 * 1024, computer: 200 * 1024 * 1024 },
  characters: 2_000_000,
  images: 300,
  chapters: 300,
  /** The least share of a PDF's pages (blank ones aside) that must hold text. */
  textPages: 0.7,
  /** From this share of a PDF's pages with words over a picture, the PDF is designed. */
  layeredPages: 0.3,
} as const;

/** A computer: its main pointer is a mouse or a trackpad, not a finger. */
export const computerQuery = '(pointer: fine)';

/** The largest file this device reads, in bytes. */
export function fileLimitOf(computer: boolean): number {
  return computer ? importLimits.fileBytes.computer : importLimits.fileBytes.phone;
}

/** «50 MB» or «200 MB». */
export function megabytes(bytes: number): string {
  return `${String(Math.round(bytes / (1024 * 1024)))} MB`;
}

/** The file cannot be turned into a text; `message` is in pt-BR, for the Professor. */
export class ImportRefusedError extends Error {
  override readonly name = 'ImportRefusedError';
}

/** A PDF whose text cannot be read (scanned, or its font garbled): it can only come in as pages. */
export class ScannedPdfError extends ImportRefusedError {}

/**
 * A PDF the app does not recommend reading as text (owner, 2026-12-29): `designed` when its words
 * sit over its pictures, as a Canva or InDesign page; `scanned` when it has no words to read.
 * The Professor chooses: its pages as images, or (a designed one) its text anyway.
 */
export interface PdfVerdict {
  readonly kind: 'designed' | 'scanned';
  readonly pages: number;
  /** What its parts are, when its pages name them («os 5 módulos»): they become the chapters. */
  readonly parts: string | null;
}

/** A chapter break or a block, as a reader finds them in reading order. */
export type FlowItem = { readonly chapter: string } | DraftBlock;

const length = (value: string) => Array.from(value).length;

/** A paragraph's text with its whitespace made one space, and nothing the contract refuses. */
export function tidy(value: string): string {
  return cleanText(value).replace(/\s+/g, ' ').trim();
}

/** The value cut to `max` characters, with «…» when it was longer. */
export function clip(value: string, max: number): string {
  const chars = Array.from(value);
  return chars.length <= max ? value : `${chars.slice(0, max - 1).join('').trimEnd()}…`;
}

export const paragraph = (text: string, emphasis: readonly Emphasis[] = []): DraftBlock => ({ kind: 'paragraph', text, emphasis, image: null });
export const imageBlock = (image: Blob, caption = '', wholePage?: number): DraftBlock => ({
  kind: 'image',
  text: clip(tidy(caption), libraryLimits.caption),
  emphasis: [],
  image,
  ...(wholePage === undefined ? {} : { wholePage }),
});

/** Splits a text over the block limit at sentence ends, or at spaces when a sentence is too long. */
function splitLong(block: DraftBlock): DraftBlock[] {
  const max = libraryLimits.blockText;
  if (block.kind === 'image' || length(block.text) <= max) {
    return [block];
  }
  const parts: DraftBlock[] = [];
  let rest = block.text;
  let offset = 0;
  while (length(rest) > max) {
    const window = Array.from(rest).slice(0, max).join('');
    const sentence = Math.max(window.lastIndexOf('. '), window.lastIndexOf('\n'));
    const space = window.lastIndexOf(' ');
    const cut = sentence > max / 2 ? sentence + 1 : space > 0 ? space : window.length;
    parts.push({ ...block, text: rest.slice(0, cut).trimEnd(), emphasis: spansWithin(block.emphasis, offset, offset + cut) });
    const skipped = rest.slice(cut).length - rest.slice(cut).trimStart().length;
    offset += cut + skipped;
    rest = rest.slice(cut + skipped);
  }
  parts.push({ ...block, text: rest, emphasis: spansWithin(block.emphasis, offset, offset + rest.length) });
  return parts;
}

function spansWithin(spans: readonly Emphasis[], from: number, to: number): Emphasis[] {
  return spans
    .map((span) => ({ ...span, start: Math.max(span.start, from) - from, end: Math.min(span.end, to) - from }))
    .filter((span) => span.start < span.end);
}

/** A list keeps at most 200 lines a block: a longer one goes on in another list. */
function splitList(block: DraftBlock): DraftBlock[] {
  if (block.kind !== 'list' && block.kind !== 'orderedList') {
    return [block];
  }
  const lines = block.text.split('\n');
  const parts: DraftBlock[] = [];
  for (let at = 0; at < lines.length; at += libraryLimits.listLines) {
    parts.push({ ...block, text: lines.slice(at, at + libraryLimits.listLines).join('\n') });
  }
  return parts;
}

/** A block the contract takes as it is: a heading too long to be one becomes a paragraph. */
function fitBlock(block: DraftBlock): DraftBlock[] {
  if ((block.kind === 'heading2' || block.kind === 'heading3') && length(block.text) > libraryLimits.heading) {
    return splitLong({ ...block, kind: 'paragraph' });
  }
  return splitList(block).flatMap(splitLong);
}

const blockLength = (block: DraftBlock) => length(block.text);

type RawChapter = { readonly title: string; readonly blocks: readonly DraftBlock[] };

/**
 * The chapters of a reading flow: a break starts one, blocks before the first break go in a
 * chapter named after the text, and a chapter over a save's limits (2,000 blocks, 200,000
 * characters) goes on in «(parte 2)» and so on. Chapters left empty are dropped. A flow with
 * more breaks than a text's 300 chapters joins them, in reading order, a few to a chapter: the
 * first gives the chapter its title and each next one becomes a subtitle in it, so the
 * Professor never splits the file over the count (owner, 2026-12-29).
 */
export function chaptersOf(flow: readonly FlowItem[], textTitle: string): DraftChapter[] {
  const raw: { readonly title: string; readonly blocks: DraftBlock[] }[] = [];
  let current: { title: string; blocks: DraftBlock[] } | null = null;

  for (const item of flow) {
    if ('chapter' in item) {
      // A title right after another, with nothing between, is one title: «Parte 1 · Capítulo 1».
      if (current !== null && current.blocks.length === 0 && raw.length > 0) {
        current.title = `${current.title} · ${item.chapter}`;
      } else {
        current = { title: item.chapter, blocks: [] };
        raw.push(current);
      }
    } else {
      if (current === null) {
        current = { title: textTitle, blocks: [] };
        raw.push(current);
      }
      current.blocks.push(...fitBlock(item));
    }
  }

  let chapters = partsOf(raw);
  for (let size = Math.max(2, Math.ceil(raw.length / importLimits.chapters)); chapters.length > importLimits.chapters && size <= raw.length; size += 1) {
    chapters = partsOf(joined(raw, size));
  }
  return chapters;
}

/** Every `size` chapters in a row as one: the first's title, the others' titles as subtitles. */
function joined(raw: readonly RawChapter[], size: number): RawChapter[] {
  const groups: RawChapter[] = [];
  for (let at = 0; at < raw.length; at += size) {
    const [first, ...rest] = raw.slice(at, at + size);
    if (first !== undefined) {
      groups.push({
        title: first.title,
        blocks: [
          ...first.blocks,
          ...rest.flatMap((chapter) => {
            const title = tidy(chapter.title);
            return [...(title === '' ? [] : fitBlock({ kind: 'heading2', text: title, emphasis: [], image: null })), ...chapter.blocks];
          }),
        ],
      });
    }
  }
  return groups;
}

/** Each chapter, in parts where it passes a save's limits. */
function partsOf(raw: readonly RawChapter[]): DraftChapter[] {
  const chapters: DraftChapter[] = [];
  raw.forEach((chapter, index) => {
    const title = clip(tidy(chapter.title), libraryLimits.chapterTitle) || `Capítulo ${String(index + 1)}`;
    let part: DraftBlock[] = [];
    let size = 0;
    const parts: DraftBlock[][] = [];
    for (const block of chapter.blocks) {
      if (part.length > 0 && (part.length >= libraryLimits.blocks || size + blockLength(block) > libraryLimits.chapterCharacters)) {
        parts.push(part);
        part = [];
        size = 0;
      }
      part.push(block);
      size += blockLength(block);
    }
    if (part.length > 0) {
      parts.push(part);
    }
    parts.forEach((blocks, at) => {
      const named = at === 0 ? title : clip(`${title} (parte ${String(at + 1)})`, libraryLimits.chapterTitle);
      chapters.push({ title: named, blocks });
    });
  });
  return chapters;
}

/** The counts «O que entrou» shows, and what the text's limits check. */
export function countText(chapters: readonly DraftChapter[]) {
  let words = 0;
  let characters = 0;
  let images = 0;
  for (const chapter of chapters) {
    for (const block of chapter.blocks) {
      characters += blockLength(block);
      words += block.text.split(/\s+/).filter((word) => word !== '').length;
      images += block.image === null ? 0 : 1;
    }
  }
  return { words, characters, images, minutes: Math.ceil(words / 200) };
}

/** Refuses a text the library cannot keep, in pt-BR; otherwise returns it as it is. */
export function checkLimits(text: ImportedText): ImportedText {
  const counted = countText(text.chapters);
  if (text.chapters.length === 0 || counted.characters === 0) {
    throw new ImportRefusedError('Não achamos texto neste arquivo.');
  }
  if (counted.characters > importLimits.characters) {
    throw new ImportRefusedError('O texto passa de 2 milhões de caracteres, o limite da Biblioteca. Divida o arquivo e envie em partes.');
  }
  if (counted.images > importLimits.images) {
    throw new ImportRefusedError(`O texto tem ${counted.images.toLocaleString('pt-BR')} imagens, e a Biblioteca guarda até 300 por texto. Divida o arquivo e envie em partes.`);
  }
  if (text.chapters.length > importLimits.chapters) {
    throw new ImportRefusedError('O texto passa de 300 capítulos, o limite da Biblioteca. Divida o arquivo e envie em partes.');
  }
  return text;
}

/**
 * Whether the text came out garbled, as a PDF with a badly embedded font gives it: letters
 * swapped for symbols, replacement or private-use characters. Judged on the whole text.
 */
export function looksGarbled(text: string): boolean {
  const chars = Array.from(text.replace(/\s+/g, ''));
  if (chars.length === 0) {
    return false;
  }
  const letters = chars.filter((char) => /[\p{L}\p{N}]/u.test(char)).length;
  const broken = chars.filter((char) => /[\uFFFD\p{Co}\p{Cc}]/u.test(char)).length;
  return letters / chars.length < 0.6 || broken / chars.length > 0.02;
}
