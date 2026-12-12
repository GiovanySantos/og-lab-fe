import { type InfiniteData, useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';

import { getPublicJson } from '../../../lib/publicHttp';
import { withQuery } from '../api/diaryDates';
import type { FeedChanges } from '../api/diaryFields';
import {
  type PublicDiaryPage,
  type PublicMessage,
  type PublicMessagePage,
  type PublicDiary,
  parsePublicDiaryBody,
  parsePublicDiaryPage,
  parsePublicMessageChanges,
  parsePublicMessagePage,
} from './publicDiariesContract';

const publicDiary = (id: string) => `/diaries/public/${encodeURIComponent(id)}`;

/** The public, read-only routes of `contracts/diaries/v1/`: the only ones the public pages call. */
export const publicDiaryPaths = {
  list: '/diaries/public',
  diary: publicDiary,
  messages: (id: string) => `${publicDiary(id)}/messages`,
  changes: (id: string) => `${publicDiary(id)}/changes`,
} as const;

export const publicDiaryKeys = {
  list: (q: string) => ['public-diaries', 'list', q] as const,
  diary: (id: string) => ['public-diaries', 'diary', id] as const,
  messages: (id: string) => ['public-diaries', 'messages', id] as const,
  feedVersion: (id: string) => ['public-diaries', 'feed-version', id] as const,
};

/** What changed in a public feed since `since`; without it, only the current `feedVersion`. */
export function getPublicChanges(id: string, since: string | null, signal: AbortSignal): Promise<FeedChanges<PublicMessage>> {
  return getPublicJson(withQuery(publicDiaryPaths.changes(id), { since }), parsePublicMessageChanges, signal);
}

const firstPage: string | null = null;

/** The public diaries, a page at a time as the list scrolls, newest activity first. */
export function usePublicDiaryList(q: string) {
  return useInfiniteQuery({
    queryKey: publicDiaryKeys.list(q),
    initialPageParam: firstPage,
    queryFn: ({ pageParam, signal }) =>
      getPublicJson(withQuery(publicDiaryPaths.list, { q, cursor: pageParam }), parsePublicDiaryPage, signal),
    getNextPageParam: (page: PublicDiaryPage) => page.nextCursor,
  });
}

export function usePublicDiary(id: string | undefined) {
  return useQuery({
    queryKey: publicDiaryKeys.diary(id ?? ''),
    enabled: id !== undefined,
    queryFn: ({ signal }) => getPublicJson(publicDiaryPaths.diary(id ?? ''), parsePublicDiaryBody, signal),
  });
}

/**
 * The feed, the newest page first; older pages load as the visitor scrolls up. Its `feedVersion`
 * is read before the newest page, as the members' feed does (readings chosen 15).
 */
export function usePublicMessages(id: string) {
  const queryClient = useQueryClient();

  return useInfiniteQuery({
    queryKey: publicDiaryKeys.messages(id),
    initialPageParam: firstPage,
    queryFn: async ({ pageParam, signal }) => {
      if (pageParam === firstPage) {
        const { feedVersion } = await getPublicChanges(id, null, signal);
        queryClient.setQueryData(publicDiaryKeys.feedVersion(id), feedVersion);
      }
      return getPublicJson(withQuery(publicDiaryPaths.messages(id), { before: pageParam }), parsePublicMessagePage, signal);
    },
    getNextPageParam: (page: PublicMessagePage) => page.nextBefore,
  });
}

export function listedPublicDiaries(data: InfiniteData<PublicDiaryPage> | undefined): readonly PublicDiary[] {
  return data === undefined ? [] : data.pages.flatMap((page) => page.diaries);
}

export function publicFeedMessages(data: InfiniteData<PublicMessagePage> | undefined): readonly PublicMessage[] {
  return data === undefined ? [] : [...data.pages].reverse().flatMap((page) => page.messages);
}
