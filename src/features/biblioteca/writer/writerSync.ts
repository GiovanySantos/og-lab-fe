import type { BlockInput, Chapter, ChapterSave, ChapterStatus, LibraryText } from '../api/libraryContract';
import { libraryLimits } from '../api/libraryContract';
import { cleanText, importLimits } from '../import/importModel';
import { type BlockKind, blockKindLabels } from '../libraryText';
import type { WriterBlock, WriterChapter } from './writerDom';

/** The library v1 routes the writer saves through. */
export interface WriterServices {
  readonly createChapter: (textId: string, title: string) => Promise<Chapter>;
  readonly saveChapter: (textId: string, chapterId: string, save: ChapterSave) => Promise<Chapter>;
  readonly deleteChapter: (textId: string, chapterId: string) => Promise<unknown>;
  readonly orderChapters: (textId: string, chapterIds: readonly string[]) => Promise<LibraryText>;
  readonly setChapterStatus: (textId: string, chapterId: string, status: ChapterStatus) => Promise<Chapter>;
}

/** A chapter as the server last answered it: its version, what was saved, and its status. */
export interface SavedChapter {
  readonly version: number;
  readonly signature: string;
  readonly status: ChapterStatus;
}

/** The text as the server holds it, for the next save: its chapters by id, in order. */
export interface SavedText {
  readonly chapters: ReadonlyMap<string, SavedChapter>;
  readonly order: readonly string[];
}

const count = (value: string) => Array.from(value).length;

/** Each kind of block as the contract writes it. */
export const blockShapes: Readonly<Record<BlockKind, Pick<BlockInput, 'type' | 'level' | 'ordered'>>> = {
  paragraph: { type: 'paragraph', level: null, ordered: null },
  heading2: { type: 'heading', level: 2, ordered: null },
  heading3: { type: 'heading', level: 3, ordered: null },
  quote: { type: 'quote', level: null, ordered: null },
  list: { type: 'list', level: null, ordered: false },
  orderedList: { type: 'list', level: null, ordered: true },
  note: { type: 'note', level: null, ordered: null },
  image: { type: 'image', level: null, ordered: null },
  page: { type: 'page', level: null, ordered: null },
};

function maxOf(block: WriterBlock): number {
  switch (block.kind) {
    case 'heading2':
    case 'heading3':
      return libraryLimits.heading;
    case 'image':
      return libraryLimits.caption;
    case 'quote':
      return libraryLimits.quote;
    case 'note':
      return libraryLimits.note;
    default:
      return libraryLimits.blockText;
  }
}

function inputOf(block: WriterBlock): BlockInput | string {
  const text = cleanText(block.text);
  const label = blockKindLabels[block.kind];
  if ((block.kind === 'list' || block.kind === 'orderedList') && text.split('\n').length > libraryLimits.listLines) {
    return `uma lista tem até ${String(libraryLimits.listLines)} itens. Divida-a em duas.`;
  }
  if (count(text) > maxOf(block)) {
    return `${label.toLowerCase()} de até ${maxOf(block).toLocaleString('pt-BR')} caracteres. Divida o trecho.`;
  }
  return {
    id: block.id,
    ...blockShapes[block.kind],
    text,
    imageId: block.imageId,
    emphasis: block.emphasis.filter((span) => span.end <= text.length).slice(0, libraryLimits.emphasis),
  };
}

/** A chapter as its save sends it, or why it cannot be sent, in pt-BR. */
export function saveOf(chapter: WriterChapter, expectedVersion: number): ChapterSave | string {
  const title = cleanText(chapter.title).replace(/\s+/g, ' ').trim();
  const where = `No capítulo «${title.slice(0, 60)}»`;
  if (count(title) > libraryLimits.chapterTitle) {
    return `${where}: o título tem até ${String(libraryLimits.chapterTitle)} caracteres.`;
  }
  if (chapter.blocks.length > libraryLimits.blocks) {
    return `${where}: um capítulo tem até ${libraryLimits.blocks.toLocaleString('pt-BR')} blocos. Divida-o com um título de capítulo.`;
  }
  const blocks: BlockInput[] = [];
  for (const block of chapter.blocks) {
    const input = inputOf(block);
    if (typeof input === 'string') {
      return `${where}: ${input}`;
    }
    blocks.push(input);
  }
  if (blocks.reduce((sum, block) => sum + count(block.text), 0) > libraryLimits.chapterCharacters) {
    return `${where}: um capítulo tem até ${libraryLimits.chapterCharacters.toLocaleString('pt-BR')} caracteres. Divida-o com um título de capítulo.`;
  }
  return { title, expectedVersion, blocks };
}

/** What a chapter's save holds but its ids, to tell a chapter that changed from one that did not. */
export function signatureOf(save: ChapterSave): string {
  return JSON.stringify([save.title, save.blocks.map((block) => [block.type, block.level, block.ordered, block.text, block.imageId, block.emphasis])]);
}

/** The text as loaded, for the first save. */
export function savedTextOf(chapters: readonly Chapter[], signatures: ReadonlyMap<string, string>): SavedText {
  return {
    chapters: new Map(chapters.map((chapter) => [chapter.id, { version: chapter.version, signature: signatures.get(chapter.id) ?? '', status: chapter.status }])),
    order: chapters.map((chapter) => chapter.id),
  };
}

/** The first chapter that cannot be sent, in pt-BR, or `null`: checked before anything is sent. */
export function problemOf(chapters: readonly WriterChapter[]): string | null {
  if (chapters.length > importLimits.chapters) {
    return `Um texto tem até ${String(importLimits.chapters)} capítulos. Junte alguns tirando o título de capítulo.`;
  }
  for (const chapter of chapters) {
    const save = saveOf(chapter, 0);
    if (typeof save === 'string') {
      return save;
    }
  }
  return null;
}

/**
 * Brings the server to what the page holds: creates the chapters that are new, saves the ones
 * that changed against their version (library v1, reading 6), deletes the ones taken out and
 * sets the order. The ids the server gives are written back on the page (`onChapterId` for
 * the chapter before the first title, which has no element of its own). With `publish`, every
 * chapter ends published. A refusal rejects, and what was done before it stays done.
 */
export async function syncText(
  services: WriterServices,
  textId: string,
  chapters: readonly WriterChapter[],
  saved: SavedText,
  { publish, onChapterId }: { readonly publish: boolean; readonly onChapterId: (chapter: WriterChapter, id: string) => void },
): Promise<SavedText> {
  const next = new Map(saved.chapters);
  const order: string[] = [];

  for (const chapter of chapters) {
    let id = chapter.id !== null && next.has(chapter.id) ? chapter.id : null;
    if (id === null) {
      const created = await services.createChapter(textId, cleanText(chapter.title).replace(/\s+/g, ' ').trim().slice(0, libraryLimits.chapterTitle));
      id = created.id;
      next.set(id, { version: created.version, signature: '', status: created.status });
      onChapterId(chapter, id);
    }
    order.push(id);
    const known = next.get(id) ?? { version: 1, signature: '', status: 'draft' };
    const save = saveOf(chapter, known.version);
    if (typeof save === 'string') {
      throw new Error(save);
    }
    let status = known.status;
    if (signatureOf(save) !== known.signature) {
      const answer = await services.saveChapter(textId, id, save);
      answer.blocks.forEach((block, index) => {
        const element = chapter.blocks[index]?.element;
        if (element instanceof HTMLElement && element.isConnected) {
          element.dataset['block'] = block.id;
        }
      });
      next.set(id, { version: answer.version, signature: signatureOf(save), status: answer.status });
      status = answer.status;
    }
    if (publish && status !== 'published') {
      const answer = await services.setChapterStatus(textId, id, 'published');
      next.set(id, { ...(next.get(id) ?? known), version: answer.version, status: answer.status });
    }
  }

  for (const id of saved.order.filter((each) => !order.includes(each))) {
    await services.deleteChapter(textId, id);
    next.delete(id);
  }
  // A new chapter comes last (reading 5): the order is sent only when that is not the page's.
  const kept = saved.order.filter((each) => order.includes(each));
  const created = order.filter((each) => !saved.order.includes(each));
  if ([...kept, ...created].join() !== order.join()) {
    await services.orderChapters(textId, order);
  }
  return { chapters: next, order };
}
