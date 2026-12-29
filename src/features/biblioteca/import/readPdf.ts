import { extractImages, extractOutline, extractTextItems, getDocumentProxy, getMeta } from 'unpdf';

import { type ImportedText, ImportRefusedError, chaptersOf, checkLimits, tidy } from './importModel';
import { type PdfPageContent, type PdfPicture, layOutPdf } from './pdfLayout';

/** An image smaller than this on either side, in pixels or in points, is an ornament: left out. */
const TINY = 24;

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
    for (const [index, runs] of items.entries()) {
      const images = await extractImages(document, index + 1, { format: 'png' });
      const pictures: PdfPicture[] = images
        .filter((image) => image.width >= TINY && image.height >= TINY && image.bounds.width >= TINY && image.bounds.height >= TINY)
        .map((image) => ({
          key: `${String(image.width)}x${String(image.height)}:${fingerprint(image.data)}`,
          top: image.bounds.y + image.bounds.height,
          width: image.width,
          height: image.height,
          blob: new Blob([new Uint8Array(image.data)], { type: 'image/png' }),
        }));
      pages.push({ runs, pictures });
      onPage(index + 1, items.length);
    }
    const outline = await extractOutline(document);
    const bookmarks = outline.flatMap((item) => (item.targetPageNumber === null || tidy(item.title) === '' ? [] : [{ title: item.title, page: item.targetPageNumber }]));
    const { info } = await getMeta(document);
    const title = tidy(info.Title ?? '') || fileTitle;
    const layout = layOutPdf(pages, bookmarks);
    return checkLimits({ title, author: tidy(info.Author ?? ''), source: 'pdf', chapters: chaptersOf(layout.flow, title), report: layout.report });
  } finally {
    await document.cleanup();
  }
}
