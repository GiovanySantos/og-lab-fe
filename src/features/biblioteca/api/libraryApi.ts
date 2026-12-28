import { type QueryClient, useQuery } from '@tanstack/react-query';

import { requestJson } from '../../../lib/http';
import {
  type AudienceOptions,
  type Chapter,
  type ChapterSave,
  type ChapterStatus,
  chapterSaveBody,
  type LibraryText,
  type MyText,
  type NewText,
  newTextBody,
  parseAudiencesBody,
  parseChapterBody,
  parseMineBody,
  parseNoContent,
  parseShelfBody,
  parseTextBody,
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

/** After a write: everything of the library reads again, so the shelf and the text agree. */
export function refreshLibrary(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: libraryKeys.all });
}
