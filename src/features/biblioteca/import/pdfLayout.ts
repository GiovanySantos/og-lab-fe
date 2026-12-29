import { type CleanupReport, type FlowItem, ScannedPdfError, importLimits, imageBlock, looksGarbled, paragraph, tidy } from './importModel';

/*
 * The PDF cleanup of the plan (phase 4, «A limpeza do PDF»), on what pdf.js read from each page:
 * blank pages out, lines repeated at the top or foot of at least half the pages out (even when
 * only a number changes), page numbers out, «conti-» + «nua» joined, lines joined into
 * paragraphs by the space between them, chapters from the bookmarks or else from the lines in a
 * much larger font, images where they stood with the ones repeated on every page out, a page
 * that is only an image kept as one and reported, and the file read as pages instead
 * (`ScannedPdfError`) when under 70% of its pages (blank ones aside) hold text or the text is
 * garbled. Pure: `readPdf.ts` feeds it.
 */

/** A run of text as pdf.js gives it, in points from the page's bottom left. */
export interface PdfRun {
  readonly str: string;
  readonly x: number;
  readonly y: number;
  readonly fontSize: number;
}

/** An image painted on a page: `key` is the same for the same image on every page. */
export interface PdfPicture {
  readonly key: string;
  /** The top of the image on the page, in points from the bottom. */
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly blob: Blob;
}

export interface PdfPageContent {
  readonly runs: readonly PdfRun[];
  readonly pictures: readonly PdfPicture[];
}

/** A bookmark of the PDF's outline, at its top level. */
export interface PdfBookmark {
  readonly title: string;
  readonly page: number;
}

export interface PdfLayout {
  readonly flow: readonly FlowItem[];
  readonly report: CleanupReport;
}

interface Line {
  text: string;
  size: number;
  y: number;
}

const round = (value: number) => Math.round(value * 2) / 2;

/** The runs of a page as lines, top to bottom: runs on one baseline make one line. */
export function linesOf(runs: readonly PdfRun[]): Line[] {
  const kept = runs.filter((run) => run.str.trim() !== '').toSorted((a, b) => b.y - a.y || a.x - b.x);
  const lines: { y: number; size: number; runs: PdfRun[] }[] = [];
  for (const run of kept) {
    const last = lines.at(-1);
    if (last !== undefined && Math.abs(last.y - run.y) < Math.max(last.size, run.fontSize) * 0.5) {
      last.runs.push(run);
      last.size = Math.max(last.size, run.fontSize);
    } else {
      lines.push({ y: run.y, size: run.fontSize, runs: [run] });
    }
  }
  return lines.map((line) => {
    const ordered = line.runs.toSorted((a, b) => a.x - b.x);
    // A hyphen set as a run of its own ends the word before it, with no space.
    const text = ordered.reduce(
      (out, run) => (out === '' || out.endsWith(' ') || run.str.startsWith(' ') || /^[-‐]$/.test(run.str) ? out + run.str : `${out} ${run.str}`),
      '',
    );
    return { text: tidy(text), size: round(sizeOfWords(line.runs) ?? line.size), y: line.y };
  });
}

const wordCharacters = (text: string) => text.match(/[\p{L}\p{N}]/gu)?.length ?? 0;

/**
 * The size most of a line's letters and digits are set in, so a bullet or a symbol set larger
 * than its words does not make the line a heading; `null` for a line with no letter or digit.
 */
function sizeOfWords(runs: readonly PdfRun[]): number | null {
  const weight = new Map<number, number>();
  for (const run of runs) {
    const count = wordCharacters(run.str);
    if (count > 0) {
      weight.set(run.fontSize, (weight.get(run.fontSize) ?? 0) + count);
    }
  }
  let best: number | null = null;
  let bestWeight = 0;
  for (const [size, total] of weight) {
    if (total > bestWeight || (total === bestWeight && best !== null && size > best)) {
      best = size;
      bestWeight = total;
    }
  }
  return best;
}

const pageNumber = /^(?:p(?:á|a)g(?:ina)?\.?\s*)?[-–—]?\s*(?:\d{1,4}|[ivxlcdm]{1,7})\s*[-–—]?(?:\s*(?:de|of|\/)\s*\d{1,4})?$/i;
const shapeOf = (text: string) => text.toLowerCase().replace(/\d+/g, '#').replace(/\s+/g, ' ');
const EDGE = 2;

/** The lines that stand in the top or foot `EDGE` lines of a page. */
function edges(lines: readonly Line[]): Line[] {
  if (lines.length <= EDGE * 2) {
    return [...lines];
  }
  return [...lines.slice(0, EDGE), ...lines.slice(-EDGE)];
}

/**
 * How much larger than the body a title is set, at least: 1.15, since a designed PDF (Canva)
 * sets its section titles at 28 pt over a 24 pt body.
 */
const headingRatio = 1.15;

/** The size most of the text is set in: the body. */
function bodySize(pages: readonly Line[][]): number {
  const weight = new Map<number, number>();
  for (const line of pages.flat()) {
    weight.set(line.size, (weight.get(line.size) ?? 0) + line.text.length);
  }
  let best = 0;
  let bestWeight = -1;
  for (const [size, total] of weight) {
    if (total > bestWeight) {
      best = size;
      bestWeight = total;
    }
  }
  return best;
}

const endsSentence = (text: string) => /[.!?:;…»”")]$/.test(text);

/** Lays out a PDF's pages as the library's flow, or refuses the file (in pt-BR). */
export function layOutPdf(pages: readonly PdfPageContent[], bookmarks: readonly PdfBookmark[]): PdfLayout {
  let lines = pages.map((page) => linesOf(page.runs));
  const report = { blankPages: 0, repeatedLines: 0, pageNumbers: 0, hyphens: 0, repeatedImages: 0 };

  // Headers and footers: the same line, numbers aside, at an edge of at least half the pages.
  const textPages = lines.filter((page) => page.length > 0).length;
  const seen = new Map<string, number>();
  for (const page of lines) {
    for (const shape of new Set(edges(page).map((line) => shapeOf(line.text)))) {
      seen.set(shape, (seen.get(shape) ?? 0) + 1);
    }
  }
  const repeated = new Set([...seen].filter(([, count]) => count >= Math.max(2, Math.ceil(textPages / 2))).map(([shape]) => shape));
  lines = lines.map((page) => {
    const edge = new Set(edges(page));
    return page.filter((line) => {
      if (!edge.has(line)) {
        return true;
      }
      if (pageNumber.test(line.text)) {
        report.pageNumbers += 1;
        return false;
      }
      if (repeated.has(shapeOf(line.text))) {
        report.repeatedLines += 1;
        return false;
      }
      return true;
    });
  });

  // Images on every other page, such as a logo or a background, go.
  const keyPages = new Map<string, number>();
  for (const page of pages) {
    for (const key of new Set(page.pictures.map((picture) => picture.key))) {
      keyPages.set(key, (keyPages.get(key) ?? 0) + 1);
    }
  }
  const everywhere = (key: string) => pages.length > 1 && (keyPages.get(key) ?? 0) >= Math.max(2, Math.ceil(pages.length / 2));

  const body = bodySize(lines);
  const isHeading = (line: Line) => line.size >= body * headingRatio && (line.text.match(/\p{L}/gu)?.length ?? 0) >= 3;
  const allHeadingSizes = [...new Set(lines.flat().filter(isHeading).map((line) => line.size))].toSorted((a, b) => b - a);
  const useBookmarks = bookmarks.length > 0;
  // Chapters are the largest titles that repeat: a size set on fewer than 3 pages is a cover or
  // a banner (a designed PDF's «Módulo» page), which opens the chapter that follows it.
  const pagesOfSize = (size: number) => new Set(lines.flatMap((pageLines, index) => (pageLines.some((line) => line.size === size && isHeading(line)) ? [index] : []))).size;
  const chapterSize = useBookmarks ? null : (allHeadingSizes.find((size) => pagesOfSize(size) >= 3) ?? allHeadingSizes[0] ?? null);
  const opensChapter = (size: number) => chapterSize !== null && size >= chapterSize;
  const headingSizes = allHeadingSizes.filter((size) => !opensChapter(size));
  const bookmarksAt = new Map<number, PdfBookmark[]>();
  for (const bookmark of bookmarks) {
    bookmarksAt.set(bookmark.page, [...(bookmarksAt.get(bookmark.page) ?? []), bookmark]);
  }

  const flow: FlowItem[] = [];
  let paragraphText = '';
  let lastLine: Line | null = null;
  let spacing = body * 1.2;
  const spacings: number[] = [];

  const closeParagraph = () => {
    if (paragraphText !== '') {
      flow.push(paragraph(paragraphText));
    }
    paragraphText = '';
  };
  const join = (text: string) => {
    if (paragraphText === '') {
      paragraphText = text;
    } else if (/\p{L}-$/u.test(paragraphText) && /^\p{Ll}/u.test(text)) {
      paragraphText = paragraphText.slice(0, -1) + text;
      report.hyphens += 1;
    } else {
      paragraphText = `${paragraphText} ${text}`;
    }
  };

  let pagesWithText = 0;
  let nonBlank = 0;
  pages.forEach((page, index) => {
    const pageLines = lines[index] ?? [];
    const pictures = page.pictures.filter((picture) => {
      if (everywhere(picture.key)) {
        report.repeatedImages += 1;
        return false;
      }
      return true;
    });
    if (pageLines.length === 0 && pictures.length === 0) {
      report.blankPages += 1;
      return;
    }
    nonBlank += 1;
    if (pageLines.length > 0) {
      pagesWithText += 1;
    }

    const marks = bookmarksAt.get(index + 1) ?? [];
    if (marks.length > 0) {
      closeParagraph();
      for (const mark of marks) {
        flow.push({ chapter: mark.title });
      }
    }
    const markTitles = new Set(marks.map((mark) => shapeOf(tidy(mark.title))));

    type Item = { readonly line: Line } | { readonly picture: PdfPicture };
    const items: Item[] = [...pageLines.map((line) => ({ line })), ...pictures.map((picture) => ({ picture }))].toSorted(
      (a, b) => ('line' in b ? b.line.y : b.picture.top) - ('line' in a ? a.line.y : a.picture.top),
    );

    let heading: { size: number; text: string } | null = null;
    const closeHeading = () => {
      if (heading !== null) {
        const level = headingSizes.indexOf(heading.size);
        if (opensChapter(heading.size)) {
          flow.push({ chapter: heading.text });
        } else if (!markTitles.has(shapeOf(heading.text))) {
          flow.push({ kind: level <= 0 ? 'heading2' : 'heading3', text: heading.text, emphasis: [], image: null });
        }
      }
      heading = null;
    };

    for (const item of items) {
      if ('picture' in item) {
        closeHeading();
        closeParagraph();
        flow.push(imageBlock(item.picture.blob, '', pageLines.length === 0 ? index + 1 : undefined));
        lastLine = null;
        continue;
      }
      const { line } = item;
      if (isHeading(line)) {
        closeParagraph();
        if (heading !== null && heading.size === line.size) {
          heading = { size: line.size, text: `${heading.text} ${line.text}` };
        } else {
          closeHeading();
          heading = { size: line.size, text: line.text };
        }
        lastLine = null;
        continue;
      }
      closeHeading();
      if (markTitles.has(shapeOf(line.text)) && paragraphText === '') {
        lastLine = line;
        continue;
      }
      if (lastLine !== null) {
        const gap = lastLine.y - line.y;
        if (gap > 0 && line.size === lastLine.size) {
          spacings.push(gap);
          spacing = spacings.toSorted((a, b) => a - b)[Math.floor(spacings.length / 2)] ?? spacing;
        }
        if (gap > spacing * 1.4 || line.size !== lastLine.size) {
          closeParagraph();
        }
      } else if (paragraphText !== '' && endsSentence(paragraphText)) {
        // A new page: the paragraph goes on unless the last one ended a sentence.
        closeParagraph();
      }
      join(line.text);
      lastLine = line;
    }
    closeHeading();
    lastLine = null;
  });
  closeParagraph();

  if (nonBlank === 0 || pagesWithText / nonBlank < importLimits.textPages) {
    throw new ScannedPdfError(
      'Este PDF é quase todo imagem, como foto ou escaneamento das páginas. A Biblioteca guarda texto: envie um arquivo em que dê para selecionar as palavras.',
    );
  }
  const allText = flow.map((item) => ('chapter' in item ? item.chapter : item.text)).join(' ');
  if (looksGarbled(allText)) {
    throw new ScannedPdfError('O texto deste PDF veio quebrado, com letras trocadas por símbolos. Isso acontece com fontes mal embutidas: exporte o PDF de novo ou envie o arquivo original.');
  }
  return { flow, report };
}
