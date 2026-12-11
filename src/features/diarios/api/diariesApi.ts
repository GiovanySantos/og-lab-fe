import { type InfiniteData, type QueryClient, useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { requestJson } from '../../../lib/http';
import {
  type Diary,
  type DiaryMessage,
  type DiaryPage,
  type DiaryVisibility,
  type MessagePage,
  parseDiaryBody,
  parseDiaryPage,
  parseMessageBody,
  parseMessagePage,
  parseNoContent,
  parsePinnedBody,
} from './diariesContract';

/** «Todos» or «Meus diários». */
export type DiaryScope = 'all' | 'mine';

function withQuery(path: string, entries: Readonly<Record<string, string | null>>): string {
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(entries)) {
    if (value !== null && value !== '') {
      query.set(key, value);
    }
  }
  const text = query.toString();
  return text === '' ? path : `${path}?${text}`;
}

const diary = (id: string) => `/diaries/${encodeURIComponent(id)}`;
const message = (id: string, messageId: string) => `${diary(id)}/messages/${encodeURIComponent(messageId)}`;

/** The backend's `/diaries` routes (`contracts/diaries/v1/`), on the app's own origin. */
export const diaryPaths = {
  list: '/diaries',
  pinned: '/diaries/pinned',
  diary,
  pin: (id: string) => `${diary(id)}/pin`,
  read: (id: string) => `${diary(id)}/read`,
  messages: (id: string) => `${diary(id)}/messages`,
  message,
  reports: (id: string, messageId: string) => `${message(id, messageId)}/reports`,
} as const;

export const diaryKeys = {
  all: ['diaries'] as const,
  lists: ['diaries', 'list'] as const,
  list: (scope: DiaryScope, q: string) => ['diaries', 'list', scope, q] as const,
  pinned: ['diaries', 'pinned'] as const,
  diary: (id: string) => ['diaries', 'diary', id] as const,
  messages: (id: string) => ['diaries', 'messages', id] as const,
};

/** The first page of a list or a feed: no cursor. */
const firstPage: string | null = null;

/** The list, a page at a time as it scrolls, newest activity first. */
export function useDiaryList(scope: DiaryScope, q: string) {
  return useInfiniteQuery({
    queryKey: diaryKeys.list(scope, q),
    initialPageParam: firstPage,
    queryFn: ({ pageParam, signal }) =>
      requestJson('GET', withQuery(diaryPaths.list, { scope: scope === 'mine' ? 'mine' : null, q, cursor: pageParam }), {
        parse: parseDiaryPage,
        signal,
      }),
    getNextPageParam: (page: DiaryPage) => page.nextCursor,
  });
}

export function useDiary(id: string | undefined) {
  return useQuery({
    queryKey: diaryKeys.diary(id ?? ''),
    enabled: id !== undefined,
    queryFn: ({ signal }) => diariesApi.read(id ?? '', signal),
  });
}

/** The reader's one pinned diary, read for the notice that names the one a new pin replaces. */
export function usePinnedDiary() {
  return useQuery({
    queryKey: diaryKeys.pinned,
    queryFn: ({ signal }) => requestJson('GET', diaryPaths.pinned, { parse: parsePinnedBody, signal }),
  });
}

/** The feed, the newest page first; older pages load as the reader scrolls up. */
export function useDiaryMessages(id: string) {
  return useInfiniteQuery({
    queryKey: diaryKeys.messages(id),
    initialPageParam: firstPage,
    queryFn: ({ pageParam, signal }) =>
      requestJson('GET', withQuery(diaryPaths.messages(id), { before: pageParam }), {
        parse: parseMessagePage,
        signal,
      }),
    getNextPageParam: (page: MessagePage) => page.nextBefore,
  });
}

/** Every message loaded, oldest first, as the feed draws them. */
export function feedMessages(data: InfiniteData<MessagePage> | undefined): readonly DiaryMessage[] {
  return data === undefined ? [] : [...data.pages].reverse().flatMap((page) => page.messages);
}

/** Every diary loaded, in the list's order. */
export function listedDiaries(data: InfiniteData<DiaryPage> | undefined): readonly Diary[] {
  return data === undefined ? [] : data.pages.flatMap((page) => page.diaries);
}

/** Writes are never cancelled from the screen: once sent, their answer always lands. */
function writeSignal(): AbortSignal {
  return new AbortController().signal;
}

export interface DiaryDraft {
  readonly title: string;
  readonly strains: readonly string[];
  readonly visibility: DiaryVisibility;
}

export const diariesApi = {
  read: (id: string, signal: AbortSignal): Promise<Diary> =>
    requestJson('GET', diaryPaths.diary(id), { parse: parseDiaryBody, signal }),
  create: (draft: DiaryDraft): Promise<Diary> =>
    requestJson('POST', diaryPaths.list, { body: draft, parse: parseDiaryBody, signal: writeSignal() }),
  update: (id: string, draft: DiaryDraft, expectedUpdatedAt: string): Promise<Diary> =>
    requestJson('PUT', diaryPaths.diary(id), {
      body: { ...draft, expectedUpdatedAt },
      parse: parseDiaryBody,
      signal: writeSignal(),
    }),
  remove: (id: string): Promise<null> =>
    requestJson('DELETE', diaryPaths.diary(id), { parse: parseNoContent, signal: writeSignal() }),
  pin: (id: string, pinned: boolean): Promise<Diary> =>
    requestJson('PUT', diaryPaths.pin(id), { body: { pinned }, parse: parseDiaryBody, signal: writeSignal() }),
  markRead: (id: string): Promise<null> =>
    requestJson('POST', diaryPaths.read(id), { parse: parseNoContent, signal: writeSignal() }),
  send: (id: string, text: string): Promise<DiaryMessage> =>
    requestJson('POST', diaryPaths.messages(id), { body: { text }, parse: parseMessageBody, signal: writeSignal() }),
  edit: (id: string, messageId: string, text: string): Promise<DiaryMessage> =>
    requestJson('PUT', diaryPaths.message(id, messageId), {
      body: { text },
      parse: parseMessageBody,
      signal: writeSignal(),
    }),
  deleteMessage: (id: string, messageId: string): Promise<null> =>
    requestJson('DELETE', diaryPaths.message(id, messageId), { parse: parseNoContent, signal: writeSignal() }),
  report: (id: string, messageId: string): Promise<null> =>
    requestJson('POST', diaryPaths.reports(id, messageId), { parse: parseNoContent, signal: writeSignal() }),
};

/** A diary the server answered with: its own reading and every list that holds it. */
export function storeDiary(queryClient: QueryClient, updated: Diary): void {
  queryClient.setQueryData(diaryKeys.diary(updated.id), updated);
  queryClient.setQueriesData<InfiniteData<DiaryPage>>({ queryKey: diaryKeys.lists }, (data) =>
    data === undefined
      ? data
      : {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            diaries: page.diaries.map((item) => (item.id === updated.id ? updated : item)),
          })),
        },
  );
}

/**
 * A deleted diary leaves the cache at once, lists included, so `/diarios` cannot open it again
 * as the list's first while the lists refetch.
 */
export function dropDiary(queryClient: QueryClient, id: string): void {
  queryClient.removeQueries({ queryKey: diaryKeys.diary(id) });
  queryClient.removeQueries({ queryKey: diaryKeys.messages(id) });
  queryClient.setQueriesData<InfiniteData<DiaryPage>>({ queryKey: diaryKeys.lists }, (data) =>
    data === undefined
      ? data
      : { ...data, pages: data.pages.map((page) => ({ ...page, diaries: page.diaries.filter((item) => item.id !== id) })) },
  );
}

/** The feed with `change` applied to its loaded messages. */
export function updateFeed(
  queryClient: QueryClient,
  id: string,
  change: (messages: readonly DiaryMessage[]) => readonly DiaryMessage[],
): void {
  queryClient.setQueryData<InfiniteData<MessagePage>>(diaryKeys.messages(id), (data) =>
    data === undefined
      ? data
      : { ...data, pages: data.pages.map((page) => ({ ...page, messages: change(page.messages) })) },
  );
}

/** A message just sent joins the newest page, at its end. */
export function appendMessage(queryClient: QueryClient, id: string, sent: DiaryMessage): void {
  queryClient.setQueryData<InfiniteData<MessagePage>>(diaryKeys.messages(id), (data) => {
    if (data === undefined) {
      return data;
    }
    const [newest, ...older] = data.pages;
    const first: MessagePage = newest === undefined ? { messages: [sent], nextBefore: null } : { ...newest, messages: [...newest.messages, sent] };
    return { ...data, pages: [first, ...older] };
  });
}

const dayFormat = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const timeFormat = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** «08/12/2026», always the full date in Brasília time, never «hoje» or a weekday (owner, 2026-12-11). */
export function formatDiaryDay(instant: string): string {
  return dayFormat.format(new Date(instant));
}

/** «11:02», in Brasília time. */
export function formatDiaryTime(instant: string): string {
  return timeFormat.format(new Date(instant));
}

/** The public address of a diary, whose page is built later (`/public/diaries/:id`). */
export function publicDiaryUrl(id: string, origin: string = window.location.origin): string {
  return new URL(`/public/diaries/${encodeURIComponent(id)}`, origin).href;
}
