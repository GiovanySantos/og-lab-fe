import type { MarkColor, NotebookMark } from '../api/libraryContract';

/** What «Meu caderno» shows: one text or all, one colour or all, the pinned topics only, and words. */
export interface NotebookFilter {
  readonly textId: string | null;
  readonly color: MarkColor | null;
  readonly pinnedOnly: boolean;
  readonly words: string;
}

export const noFilter: NotebookFilter = { textId: null, color: null, pinnedOnly: false, words: '' };

const fold = (value: string) => value.normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase();

/** The marks that pass the filter, in the notebook's order; the words are looked for in the passage, the note and the topic. */
export function filterNotebook(marks: readonly NotebookMark[], filter: NotebookFilter): readonly NotebookMark[] {
  const words = fold(filter.words).split(/\s+/).filter((word) => word !== '');

  return marks.filter((mark) => {
    const haystack = fold(`${mark.quote} ${mark.note} ${mark.topic ?? ''}`);

    return (
      (filter.textId === null || mark.textId === filter.textId) &&
      (filter.color === null || mark.color === filter.color) &&
      (!filter.pinnedOnly || mark.topic !== null) &&
      words.every((word) => haystack.includes(word))
    );
  });
}

/** The marks grouped by text and, inside each, by chapter, keeping their order. */
export function groupNotebook(marks: readonly NotebookMark[]): readonly {
  readonly textId: string;
  readonly textTitle: string;
  readonly chapters: readonly { readonly chapterId: string; readonly chapterTitle: string; readonly marks: readonly NotebookMark[] }[];
}[] {
  const texts: { textId: string; textTitle: string; chapters: { chapterId: string; chapterTitle: string; marks: NotebookMark[] }[] }[] = [];

  for (const mark of marks) {
    let text = texts.find((each) => each.textId === mark.textId);

    if (text === undefined) {
      text = { textId: mark.textId, textTitle: mark.textTitle, chapters: [] };
      texts.push(text);
    }

    let chapter = text.chapters.find((each) => each.chapterId === mark.chapterId);

    if (chapter === undefined) {
      chapter = { chapterId: mark.chapterId, chapterTitle: mark.chapterTitle, marks: [] };
      text.chapters.push(chapter);
    }
    chapter.marks.push(mark);
  }
  return texts;
}
