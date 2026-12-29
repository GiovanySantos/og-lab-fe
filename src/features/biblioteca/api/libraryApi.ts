import { type QueryClient, useQuery } from '@tanstack/react-query';

import { requestJson } from '../../../lib/http';
import {
  type AudienceOptions,
  type Chapter,
  type ChapterSave,
  type ChapterStatus,
  chapterSaveBody,
  type LibraryText,
  type Mark,
  type MarkChange,
  markChangeBody,
  type MyText,
  type NewMark,
  newMarkBody,
  type NewText,
  newTextBody,
  type NotebookMark,
  parseAudiencesBody,
  parseChapterBody,
  parseMarkBody,
  parseMarksBody,
  parseMineBody,
  parseNoContent,
  parseNotebookBody,
  parseReviewAnsweredBody,
  parseReviewsBody,
  type ReviewAnswer,
  type ReviewAnswered,
  type Reviews,
  parseSearchBody,
  parseShelfBody,
  parseTextBody,
  type SearchResult,
  type ShelfText,
  type TextDetails,
  textDetailsBody,
  type TextProgress,
  type TextStatus,
} from './libraryContract';
import { libraryPaths } from './libraryPaths';

export const libraryKeys = {
  all: ['library'] as const,
  shelf: ['library', 'shelf'] as const,
  mine: ['library', 'mine'] as const,
  audiences: ['library', 'audiences'] as const,
  text: (textId: string) => ['library', 'text', textId] as const,
  chapter: (textId: string, chapterId: string) => ['library', 'chapter', textId, chapterId] as const,
  marks: ['library', 'marks'] as const,
  textMarks: (textId: string) => ['library', 'marks', textId] as const,
  reviews: ['library', 'marks', 'reviews'] as const,
  search: (textId: string, query: string) => ['library', 'search', textId, query] as const,
};

/** Writes are never cancelled from the screen: once sent, their answer always lands. */
const writeSignal = () => new AbortController().signal;

export const libraryApi = {
  shelf: (signal: AbortSignal): Promise<readonly ShelfText[]> =>
    requestJson('GET', libraryPaths.texts, { parse: parseShelfBody, signal }),
  mine: (signal: AbortSignal): Promise<readonly MyText[]> => requestJson('GET', libraryPaths.mine, { parse: parseMineBody, signal }),
  audiences: (signal: AbortSignal): Promise<AudienceOptions> =>
    requestJson('GET', libraryPaths.audiences, { parse: parseAudiencesBody, signal }),
  text: (textId: string, signal: AbortSignal): Promise<LibraryText> =>
    requestJson('GET', libraryPaths.text(textId), { parse: parseTextBody, signal }),
  chapter: (textId: string, chapterId: string, signal: AbortSignal): Promise<Chapter> =>
    requestJson('GET', libraryPaths.chapter(textId, chapterId), { parse: parseChapterBody, signal }),
  saveProgress: (textId: string, progress: TextProgress): Promise<null> =>
    requestJson('PUT', libraryPaths.progress(textId), {
      body: { chapterId: progress.chapterId, blockId: progress.blockId, percent: progress.percent },
      parse: parseNoContent,
      signal: writeSignal(),
    }),
  createText: (text: NewText): Promise<LibraryText> =>
    requestJson('POST', libraryPaths.texts, { body: newTextBody(text), parse: parseTextBody, signal: writeSignal() }),
  updateText: (textId: string, details: TextDetails): Promise<LibraryText> =>
    requestJson('PUT', libraryPaths.text(textId), { body: textDetailsBody(details), parse: parseTextBody, signal: writeSignal() }),
  setTextStatus: (textId: string, status: TextStatus): Promise<LibraryText> =>
    requestJson('PUT', libraryPaths.textStatus(textId), { body: { status }, parse: parseTextBody, signal: writeSignal() }),
  orderChapters: (textId: string, chapterIds: readonly string[]): Promise<LibraryText> =>
    requestJson('PUT', libraryPaths.chapters(textId), { body: { chapterIds }, parse: parseTextBody, signal: writeSignal() }),
  deleteText: (textId: string): Promise<null> =>
    requestJson('DELETE', libraryPaths.text(textId), { parse: parseNoContent, signal: writeSignal() }),
  createChapter: (textId: string, title: string): Promise<Chapter> =>
    requestJson('POST', libraryPaths.chapters(textId), { body: { title }, parse: parseChapterBody, signal: writeSignal() }),
  saveChapter: (textId: string, chapterId: string, save: ChapterSave): Promise<Chapter> =>
    requestJson('PUT', libraryPaths.chapter(textId, chapterId), { body: chapterSaveBody(save), parse: parseChapterBody, signal: writeSignal() }),
  setChapterStatus: (textId: string, chapterId: string, status: ChapterStatus): Promise<Chapter> =>
    requestJson('PUT', libraryPaths.chapterStatus(textId, chapterId), { body: { status }, parse: parseChapterBody, signal: writeSignal() }),
  deleteChapter: (textId: string, chapterId: string): Promise<null> =>
    requestJson('DELETE', libraryPaths.chapter(textId, chapterId), { parse: parseNoContent, signal: writeSignal() }),
  textMarks: (textId: string, signal: AbortSignal): Promise<readonly Mark[]> =>
    requestJson('GET', libraryPaths.textMarks(textId), { parse: parseMarksBody, signal }),
  notebook: (signal: AbortSignal): Promise<readonly NotebookMark[]> =>
    requestJson('GET', libraryPaths.marks, { parse: parseNotebookBody, signal }),
  createMark: (textId: string, mark: NewMark): Promise<Mark> =>
    requestJson('POST', libraryPaths.textMarks(textId), { body: newMarkBody(mark), parse: parseMarkBody, signal: writeSignal() }),
  changeMark: (markId: string, change: MarkChange): Promise<Mark> =>
    requestJson('PUT', libraryPaths.mark(markId), { body: markChangeBody(change), parse: parseMarkBody, signal: writeSignal() }),
  deleteMark: (markId: string): Promise<null> =>
    requestJson('DELETE', libraryPaths.mark(markId), { parse: parseNoContent, signal: writeSignal() }),
  search: (textId: string, query: string, signal: AbortSignal): Promise<readonly SearchResult[]> =>
    requestJson('GET', libraryPaths.search(textId, query), { parse: parseSearchBody, signal }),
  reviews: (signal: AbortSignal): Promise<Reviews> => requestJson('GET', libraryPaths.reviews, { parse: parseReviewsBody, signal }),
  answerReview: (markId: string, answer: ReviewAnswer): Promise<ReviewAnswered> =>
    requestJson('POST', libraryPaths.review(markId), { body: { answer }, parse: parseReviewAnsweredBody, signal: writeSignal() }),
  setReviewGoal: (cardsPerDay: number): Promise<null> =>
    requestJson('PUT', libraryPaths.reviewGoal, { body: { cardsPerDay }, parse: parseNoContent, signal: writeSignal() }),
};

export function useShelf() {
  return useQuery({ queryKey: libraryKeys.shelf, queryFn: ({ signal }) => libraryApi.shelf(signal) });
}

/**
 * The reader's own texts, or `undefined` for anyone who may not create texts (a refusal, with
 * no retry) and while it loads: the «Meus textos» tab shows only once og-lab-be answers it.
 */
export function useMyTexts() {
  return useQuery({ queryKey: libraryKeys.mine, retry: false, queryFn: ({ signal }) => libraryApi.mine(signal) });
}

/** What a Professor may name as a text's readers, kept while the editor is open (reading 13). */
export function useAudienceOptions() {
  return useQuery({ queryKey: libraryKeys.audiences, staleTime: Infinity, queryFn: ({ signal }) => libraryApi.audiences(signal) });
}

export function useLibraryText(textId: string) {
  return useQuery({ queryKey: libraryKeys.text(textId), queryFn: ({ signal }) => libraryApi.text(textId, signal) });
}

export function useChapter(textId: string, chapterId: string | undefined) {
  return useQuery({
    queryKey: libraryKeys.chapter(textId, chapterId ?? ''),
    enabled: chapterId !== undefined,
    queryFn: ({ signal }) => libraryApi.chapter(textId, chapterId ?? '', signal),
  });
}

/** After a mark's write: the marks of every text and the notebook read again. */
export function refreshMarks(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: libraryKeys.marks });
}

/** After a write: everything of the library reads again, so the shelf and the text agree. */
export function refreshLibrary(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: libraryKeys.all });
}

/**
 * The reader's marks in a text, or an error for anyone who may not mark (a refusal, with no
 * retry): the reader then draws no marking tools.
 */
export function useTextMarks(textId: string) {
  return useQuery({ queryKey: libraryKeys.textMarks(textId), retry: false, queryFn: ({ signal }) => libraryApi.textMarks(textId, signal) });
}

/** «Meu caderno»: every mark of the reader they may open now (reading 15). */
/** Today's review cards, the goal, the week and what comes next; an error for anyone who may not mark. */
export function useReviews() {
  return useQuery({ queryKey: libraryKeys.reviews, retry: false, queryFn: ({ signal }) => libraryApi.reviews(signal) });
}

export function useNotebook() {
  return useQuery({ queryKey: libraryKeys.marks, retry: false, queryFn: ({ signal }) => libraryApi.notebook(signal) });
}

/** The blocks of a text that match `query`; nothing is asked below the contract's two characters. */
export function useTextSearch(textId: string, query: string) {
  return useQuery({
    queryKey: libraryKeys.search(textId, query),
    enabled: query.length >= 2,
    queryFn: ({ signal }) => libraryApi.search(textId, query, signal),
  });
}
