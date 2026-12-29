import { headingLevels, htmlFlow } from '../import/htmlFlow';
import { type FlowItem, imageBlock, paragraph, tidy } from '../import/importModel';
import { parseMarkup } from '../import/markupTree';

/** What a paste or a drop brings: the flow to insert, and how many of its images could not come. */
export interface Pasted {
  readonly flow: readonly FlowItem[];
  readonly missingImages: number;
}

/** The bytes of a `data:` image, or `null` for any other address or a broken one. */
export function dataImage(src: string): Blob | null {
  const match = /^data:(image\/[\w.+-]+);base64,([\w+/=\s]+)$/i.exec(src.trim());
  if (match === null) {
    return null;
  }
  try {
    const bytes = Uint8Array.from(atob((match[2] ?? '').replace(/\s/g, '')), (char) => char.charCodeAt(0));
    return new Blob([bytes], { type: (match[1] ?? '').toLowerCase() });
  } catch {
    return null;
  }
}

/**
 * Reads what was pasted or dropped, as the file import reads a document (`htmlFlow`): the
 * highest heading level starts a chapter, the next one is a «Subtítulo»; paragraphs keep bold
 * and italic; lists, quotes and images keep their kind. Only an image whose bytes came with it
 * (a `data:` address, or an image file) is kept: the app reaches no other site (its CSP allows
 * only its own origin), so an image of a web page or a Google Docs file is counted as missing.
 * Plain text becomes one paragraph per run of lines between blank lines.
 */
export function pastedFlow(html: string, plain: string, files: readonly Blob[]): Pasted {
  let missingImages = 0;
  const images = files.filter((file) => file.type.startsWith('image/')).map((file) => imageBlock(file));

  if (html.trim() !== '') {
    const root = parseMarkup(html);
    const flow = htmlFlow(root, headingLevels(root), (src) => {
      const blob = dataImage(src);
      if (blob === null) {
        missingImages += 1;
      }
      return blob;
    });
    return { flow: [...flow, ...(flow.some((item) => !('chapter' in item) && item.kind === 'image') ? [] : images)], missingImages };
  }
  const paragraphs = plain
    .split(/\r?\n\s*\r?\n/)
    .map((part) => tidy(part.replace(/\s*\r?\n\s*/g, ' ')))
    .filter((part) => part !== '')
    .map((part) => paragraph(part));
  return { flow: [...paragraphs, ...images], missingImages };
}
