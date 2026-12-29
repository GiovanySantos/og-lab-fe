import { extractImages, extractOutline, extractTextItems, getDocumentProxy, getMeta } from 'unpdf';

import { type ImportedText, ImportRefusedError, ScannedPdfError, chaptersOf, checkLimits, emptyReport, importLimits, tidy } from './importModel';
import { type PdfPageContent, type PdfPicture, layOutPdf, linesOf } from './pdfLayout';
import { partsOf } from './readPdfPages';

/** An image smaller than this on either side, in pixels or in points, is an ornament: left out. */
const TINY = 24;

/** A picture that covers this share of its page, or more, is the page's background: left out. */
const BACKGROUND = 0.6;

/** A background on this many pages or fewer is a photo, not the paper's texture. */
const PHOTO_PAGES = 2;

/** A fingerprint of an image's bytes (FNV-1a): the same picture on two pages has the same one. */
export function fingerprint(data: Uint8Array): string {
  let hash = 0x811c9dc5;
  for (const byte of data) {
    hash = Math.imul(hash ^ byte, 0x01000193);
  }
  return (hash >>> 0).toString(16);
}

/**
 * Reads a PDF on the device with unpdf (pdf.js in the page, with no worker of its own): each page's text runs
 * with their place and size, its images as PNG, the bookmarks and the title, then lays them out
 * (`pdfLayout.ts`). A PDF with a password or that pdf.js cannot open is refused. `onPage` hears each page
 * read, the images being the slow part of a long PDF.
 */
export async function readPdf(file: Blob, fileTitle: string, onPage: (page: number, pages: number) => void = () => undefined): Promise<ImportedText> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let document;
  try {
    document = await getDocumentProxy(bytes, { isOffscreenCanvasSupported: false, isImageDecoderSupported: false, disableFontFace: true, useWasm: false });
  } catch {
    throw new ImportRefusedError('Não conseguimos abrir este PDF. Ele pode estar protegido por senha ou danificado.');
  }
  try {
    const { items } = await extractTextItems(document);
    const pages: PdfPageContent[] = [];
    let backgrounds = 0;
    let layered = 0;
    let withText = 0;
    /** Each page with words over a background: the background's fingerprint, unless the page is layered already. */
    const backed: string[] = [];
    for (const [index, runs] of items.entries()) {
      const images = await extractImages(document, index + 1, { format: 'png' });
      const words = runs.filter((run) => run.str.trim() !== '');
      const { width: pageWidth, height: pageHeight } = (await document.getPage(index + 1)).getViewport({ scale: 1 });
      let behind: string | undefined;
      const kept = images
        .filter((image) => image.width >= TINY && image.height >= TINY && image.bounds.width >= TINY && image.bounds.height >= TINY)
        .filter((image) => {
          // A picture under most of a page of words is its background (a designed PDF's paper texture).
          const covered = (Math.min(image.bounds.x + image.bounds.width, pageWidth) - Math.max(image.bounds.x, 0)) * (Math.min(image.bounds.y + image.bounds.height, pageHeight) - Math.max(image.bounds.y, 0));
          if (words.length > 0 && covered >= pageWidth * pageHeight * BACKGROUND) {
            backgrounds += 1;
            behind = behind ?? fingerprint(image.data);
            return false;
          }
          return true;
        });
      withText += words.length > 0 ? 1 : 0;
      // Words set over a picture: the page is a layout, not a text with figures.
      if (words.some((run) => kept.some(({ bounds }) => run.x >= bounds.x && run.x <= bounds.x + bounds.width && run.y >= bounds.y && run.y <= bounds.y + bounds.height))) {
        layered += 1;
      } else if (behind !== undefined) {
        backed.push(behind);
      }
      const pictures: PdfPicture[] = kept.map((image) => ({
          key: `${String(image.width)}x${String(image.height)}:${fingerprint(image.data)}`,
          top: image.bounds.y + image.bounds.height,
          width: image.width,
          height: image.height,
          blob: new Blob([new Uint8Array(image.data)], { type: 'image/png' }),
        }));
      pages.push({ runs, pictures });
      onPage(index + 1, items.length);
    }
    // A background on one or two pages is a photo under its words, as a slide's or a scan's with its
    // recognized text; the paper texture of a designed book repeats on more pages and stays a background.
    layered += backed.filter((key) => backed.filter((other) => other === key).length <= PHOTO_PAGES).length;
    const outline = await extractOutline(document);
    const bookmarks = outline.flatMap((item) => (item.targetPageNumber === null || tidy(item.title) === '' ? [] : [{ title: item.title, page: item.targetPageNumber }]));
    const { info } = await getMeta(document);
    const title = tidy(info.Title ?? '') || fileTitle;
    const author = tidy(info.Author ?? '');
    const parts = partsOf(items.map((runs) => linesOf(runs).map((line) => line.text)))?.label ?? null;
    let laid;
    try {
      laid = layOutPdf(pages, bookmarks);
    } catch (error) {
      if (error instanceof ScannedPdfError) {
        return { title, author, source: 'pdf', chapters: [], report: emptyReport, pdf: { kind: 'scanned', pages: pages.length, parts } };
      }
      throw error;
    }
    const report = { ...laid.report, repeatedImages: laid.report.repeatedImages + backgrounds };
    const designed = withText > 0 && layered / withText >= importLimits.layeredPages;
    return { ...checkLimits({ title, author, source: 'pdf', chapters: chaptersOf(laid.flow, title), report }), ...(designed ? { pdf: { kind: 'designed', pages: pages.length, parts } } : {}) };
  } finally {
    await document.cleanup();
  }
}
