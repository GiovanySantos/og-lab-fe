import { describe, expect, it } from 'vitest';

import notebookDefault from '../../../../contracts/library/v1/notebook.default.json';
import { parseNotebookBody } from '../api/libraryContract';
import { filterNotebook, groupNotebook, noFilter } from './notebookFilter';

const marks = parseNotebookBody(notebookDefault.body);

describe('the notebook filters', () => {
  it('filters by text, colour, pinned topic and words in the passage, note or topic', () => {
    expect(filterNotebook(marks, noFilter)).toHaveLength(4);
    expect(filterNotebook(marks, { ...noFilter, color: 'revisar' }).map((mark) => mark.quote)).toEqual(['deixe descansar por três semanas']);
    expect(filterNotebook(marks, { ...noFilter, pinnedOnly: true }).map((mark) => mark.topic)).toEqual(['Solo é organismo']);
    expect(filterNotebook(marks, { ...noFilter, words: 'TRES  partes' })).toHaveLength(1);
    expect(filterNotebook(marks, { ...noFilter, words: 'organismo' })).toHaveLength(1);
    expect(filterNotebook(marks, { ...noFilter, textId: 'outro' })).toEqual([]);
  });

  it('groups by text, then by chapter, in order', () => {
    const groups = groupNotebook(marks);

    expect(groups).toHaveLength(1);
    expect(groups[0]?.chapters.map((chapter) => [chapter.chapterTitle, chapter.marks.length])).toEqual([
      ['Por que solo vivo', 1],
      ['Montando o substrato', 3],
    ]);
  });
});
