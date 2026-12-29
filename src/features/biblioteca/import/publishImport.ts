import type { BlockInput, Chapter, ChapterSave, ChapterStatus, LibraryText, NewText, TextStatus } from '../api/libraryContract';
import type { UploadedImage } from '../../media/api/mediaContract';
import type { BlockKind } from '../libraryText';
import type { DraftChapter } from './importModel';

/** The routes a file's text goes through: library v1's and media v1's (`use=library`). */
export interface ImportServices {
  readonly createText: (text: NewText) => Promise<LibraryText>;
  readonly createChapter: (textId: string, title: string) => Promise<Chapter>;
  readonly saveChapter: (textId: string, chapterId: string, save: ChapterSave) => Promise<Chapter>;
  readonly setChapterStatus: (textId: string, chapterId: string, status: ChapterStatus) => Promise<Chapter>;
  readonly setTextStatus: (textId: string, status: TextStatus) => Promise<LibraryText>;
  /** Reduces an image as the app's photos are (2,048 px, 5 MiB) and sends it, pending; `null` when this browser cannot open it. */
  readonly sendImage: (image: Blob) => Promise<UploadedImage | null>;
}

/** How far sending is, for the screen: the chapters saved and the images sent so far. */
export interface ImportProgress {
  readonly chapters: number;
  readonly chapterTotal: number;
  readonly images: number;
  readonly imageTotal: number;
}

/** Sending stopped after the text was created: it stays a draft the Professor can open. */
export class ImportSendError extends Error {
  override readonly name = 'ImportSendError';

  constructor(
    readonly textId: string,
    override readonly cause: unknown,
  ) {
    super('Sending the imported text stopped');
  }
}

export const blockShapes: Readonly<Record<BlockKind, Pick<BlockInput, 'type' | 'level' | 'ordered'>>> = {
  paragraph: { type: 'paragraph', level: null, ordered: null },
  heading2: { type: 'heading', level: 2, ordered: null },
  heading3: { type: 'heading', level: 3, ordered: null },
  quote: { type: 'quote', level: null, ordered: null },
  list: { type: 'list', level: null, ordered: false },
  orderedList: { type: 'list', level: null, ordered: true },
  note: { type: 'note', level: null, ordered: null },
  image: { type: 'image', level: null, ordered: null },
};

/**
 * A chapter's first save: its read blocks as they are, each image with its id once sent, in
 * order; an image that could not be sent (`null`) is left out.
 */
export function chapterSaveOfDraft(chapter: DraftChapter, imageIds: readonly (string | null)[]): ChapterSave {
  let image = 0;
  const blocks = chapter.blocks.flatMap((block): BlockInput[] => {
    if (block.kind !== 'image') {
      return [{ id: null, ...blockShapes[block.kind], text: block.text, imageId: null, emphasis: block.emphasis }];
    }
    const imageId = imageIds[image++] ?? null;
    return imageId === null ? [] : [{ id: null, ...blockShapes.image, text: block.text, imageId, emphasis: [] }];
  });
  return { title: chapter.title, expectedVersion: 1, blocks };
}

/**
 * Sends a file's text: creates it (a draft, with its source), then each chapter in order,
 * its images first, then its blocks; with `publish`, each chapter and the text are published
 * at the end, so a reader never sees half a book. A failure after the text exists rejects
 * with `ImportSendError`, naming the draft to open.
 */
export async function sendImport(
  text: NewText,
  chapters: readonly DraftChapter[],
  publish: boolean,
  services: ImportServices,
  onProgress: (progress: ImportProgress) => void,
): Promise<string> {
  const created = await services.createText(text);
  const imageTotal = chapters.reduce((sum, chapter) => sum + chapter.blocks.filter((block) => block.image !== null).length, 0);
  let images = 0;
  const saved: string[] = [];
  const report = () => {
    onProgress({ chapters: saved.length, chapterTotal: chapters.length, images, imageTotal });
  };
  report();
  try {
    for (const chapter of chapters) {
      const made = await services.createChapter(created.id, chapter.title);
      const imageIds: (string | null)[] = [];
      for (const block of chapter.blocks) {
        if (block.image !== null) {
          imageIds.push((await services.sendImage(block.image))?.id ?? null);
          images += 1;
          report();
        }
      }
      await services.saveChapter(created.id, made.id, chapterSaveOfDraft(chapter, imageIds));
      saved.push(made.id);
      report();
    }
    if (publish) {
      for (const chapterId of saved) {
        await services.setChapterStatus(created.id, chapterId, 'published');
      }
      await services.setTextStatus(created.id, 'published');
    }
  } catch (error) {
    throw new ImportSendError(created.id, error);
  }
  return created.id;
}
