import { uploadImage } from '../../media/api/mediaApi';
import { mediaLimits } from '../../media/api/mediaContract';
import { UnreadableImageError, reduceImage } from '../../media/reduceImage';
import { libraryApi } from '../api/libraryApi';
import { type ImportedText, countText } from './importModel';
import type { ImportServices } from './publishImport';

/** «5 capítulos, 18.200 palavras e 14 imagens», or «1 capítulo e 2 palavras» with no image. */
export function importSummary(text: ImportedText): string {
  const counted = countText(text.chapters);
  const chapters = `${text.chapters.length.toLocaleString('pt-BR')} ${text.chapters.length === 1 ? 'capítulo' : 'capítulos'}`;
  const words = `${counted.words.toLocaleString('pt-BR')} ${counted.words === 1 ? 'palavra' : 'palavras'}`;
  return counted.images === 0 ? `${chapters} e ${words}` : `${chapters}, ${words} e ${counted.images.toLocaleString('pt-BR')} ${counted.images === 1 ? 'imagem' : 'imagens'}`;
}

/** The routes the review sends through; an image this browser cannot open is left out. */
export const importServices: ImportServices = {
  createText: libraryApi.createText,
  createChapter: libraryApi.createChapter,
  saveChapter: libraryApi.saveChapter,
  setChapterStatus: libraryApi.setChapterStatus,
  setTextStatus: libraryApi.setTextStatus,
  sendImage: async (image) => {
    let reduced: Blob;
    try {
      reduced = await reduceImage(image, mediaLimits.reduceTo.library, mediaLimits.maxBytes.library);
    } catch (error) {
      if (error instanceof UnreadableImageError) {
        return null;
      }
      throw error;
    }
    return uploadImage('library', reduced);
  },
};

/** «Página 31», «Páginas 31 a 33», «Páginas 4, 31 a 33»: pages grouped into runs. */
export function pageRuns(pages: readonly number[]): string {
  const sorted = [...new Set(pages)].toSorted((a, b) => a - b);
  const runs: string[] = [];
  let start = sorted[0];
  let end = start;
  for (const page of [...sorted.slice(1), undefined]) {
    if (page !== undefined && end !== undefined && page === end + 1) {
      end = page;
      continue;
    }
    if (start !== undefined && end !== undefined) {
      runs.push(start === end ? String(start) : `${String(start)} a ${String(end)}`);
    }
    start = page;
    end = page;
  }
  const label = runs.join(', ');
  return sorted.length === 1 ? `Página ${label} é só imagem.` : `Páginas ${label} são só imagem.`;
}

/** What the PDF cleanup took out, as «Limpamos» lists it; empty when it took out nothing. */
export function cleanupLines(text: ImportedText): string[] {
  const { blankPages, repeatedLines, pageNumbers, hyphens, repeatedImages } = text.report;
  return [
    blankPages > 0 ? `${blankPages.toLocaleString('pt-BR')} ${blankPages === 1 ? 'página em branco' : 'páginas em branco'}` : null,
    repeatedLines > 0 ? 'cabeçalhos e rodapés repetidos' : null,
    pageNumbers > 0 && hyphens > 0 ? 'números de página e hifens de quebra de linha' : pageNumbers > 0 ? 'números de página' : hyphens > 0 ? 'hifens de quebra de linha' : null,
    repeatedImages > 0 ? 'imagens repetidas em toda página, como logotipos' : null,
  ].filter((line) => line !== null);
}

