import { type InfiniteData, useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { getPublicJson } from '../../../lib/publicHttp';
import { withQuery } from '../api/diaryDates';
import {
  type PublicDiaryPage,
  type PublicMessage,
  type PublicMessagePage,
  type PublicDiary,
  parsePublicDiaryBody,
  parsePublicDiaryPage,
  parsePublicMessagePage,
} from './publicDiariesContract';

const publicDiary = (id: string) => `/diaries/public/${encodeURIComponent(id)}`;

/** The public, read-only routes of `contracts/diaries/v1/`: the only ones the public pages call. */
export const publicDiaryPaths = {
  list: '/diaries/public',
  diary: publicDiary,
  messages: (id: string) => `${publicDiary(id)}/messages`,
} as const;

export const publicDiaryKeys = {
  list: (q: string) => ['public-diaries', 'list', q] as const,
  diary: (id: string) => ['public-diaries', 'diary', id] as const,
  messages: (id: string) => ['public-diaries', 'messages', id] as const,
};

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

/** The feed, the newest page first; older pages load as the visitor scrolls up. */
export function usePublicMessages(id: string) {
  return useInfiniteQuery({
    queryKey: publicDiaryKeys.messages(id),
    initialPageParam: firstPage,
    queryFn: ({ pageParam, signal }) =>
      getPublicJson(withQuery(publicDiaryPaths.messages(id), { before: pageParam }), parsePublicMessagePage, signal),
    getNextPageParam: (page: PublicMessagePage) => page.nextBefore,
  });
}

export function listedPublicDiaries(data: InfiniteData<PublicDiaryPage> | undefined): readonly PublicDiary[] {
  return data === undefined ? [] : data.pages.flatMap((page) => page.diaries);
}

export function publicFeedMessages(data: InfiniteData<PublicMessagePage> | undefined): readonly PublicMessage[] {
  return data === undefined ? [] : [...data.pages].reverse().flatMap((page) => page.messages);
}
