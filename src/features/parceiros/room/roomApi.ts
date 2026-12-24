import { type InfiniteData, type QueryClient, useInfiniteQuery, useQueryClient } from '@tanstack/react-query';

import { requestJson } from '../../../lib/http';
import { withQuery } from '../../diarios/api/diaryDates';
import type { FeedChanges } from '../../diarios/api/diaryFields';
import { partnerPaths } from '../api/partnerPaths';
import {
  type RoomMessage,
  type RoomMessagePage,
  parseRoomChanges,
  parseRoomMessageBody,
  parseRoomMessagePage,
  parseRoomNoContent,
} from './roomContract';

/** The backend's room routes (`contracts/creator-rooms/v1/`), under a space's id. */
export const roomPaths = {
  messages: (id: string) => `${partnerPaths.partner(id)}/messages`,
  changes: (id: string) => `${partnerPaths.partner(id)}/messages/changes`,
  message: (id: string, messageId: string) => `${partnerPaths.partner(id)}/messages/${encodeURIComponent(messageId)}`,
  reports: (id: string, messageId: string) => `${partnerPaths.partner(id)}/messages/${encodeURIComponent(messageId)}/reports`,
} as const;

/** Under `partners`, so a write anywhere in Parceiros can read the rooms again with the rest. */
export const roomKeys = {
  messages: (id: string) => ['partners', 'room', id, 'messages'] as const,
  feedVersion: (id: string) => ['partners', 'room', id, 'feed-version'] as const,
};

/** Writes are never cancelled from the screen: once sent, their answer always lands. */
function writeSignal(): AbortSignal {
  return new AbortController().signal;
}

export const roomApi = {
  page: (id: string, before: string | null, signal: AbortSignal): Promise<RoomMessagePage> =>
    requestJson('GET', withQuery(roomPaths.messages(id), { before }), { parse: parseRoomMessagePage, signal }),
  changes: (id: string, since: string | null, signal: AbortSignal): Promise<FeedChanges<RoomMessage>> =>
    requestJson('GET', withQuery(roomPaths.changes(id), { since }), { parse: parseRoomChanges, signal }),
  /** `{ text }`, or `{ text, imageId }` with a photo already sent (readings chosen 9). */
  send: (id: string, text: string, imageId: string | null = null): Promise<RoomMessage> =>
    requestJson('POST', roomPaths.messages(id), {
      body: imageId === null ? { text } : { text, imageId },
      parse: parseRoomMessageBody,
      signal: writeSignal(),
    }),
  edit: (id: string, messageId: string, text: string): Promise<RoomMessage> =>
    requestJson('PUT', roomPaths.message(id, messageId), { body: { text }, parse: parseRoomMessageBody, signal: writeSignal() }),
  remove: (id: string, messageId: string): Promise<null> =>
    requestJson('DELETE', roomPaths.message(id, messageId), { parse: parseRoomNoContent, signal: writeSignal() }),
  report: (id: string, messageId: string): Promise<null> =>
    requestJson('POST', roomPaths.reports(id, messageId), { parse: parseRoomNoContent, signal: writeSignal() }),
};

/** The first page of the feed: no cursor. */
const firstPage: string | null = null;

/** The room's feed, the newest page first; as Diários', it reads the `feedVersion` before the newest page. */
export function useRoomMessages(id: string) {
  const queryClient = useQueryClient();

  return useInfiniteQuery({
    queryKey: roomKeys.messages(id),
    initialPageParam: firstPage,
    queryFn: async ({ pageParam, signal }) => {
      if (pageParam === firstPage) {
        const { feedVersion } = await roomApi.changes(id, null, signal);
        queryClient.setQueryData(roomKeys.feedVersion(id), feedVersion);
      }
      return roomApi.page(id, pageParam, signal);
    },
    getNextPageParam: (page: RoomMessagePage) => page.nextBefore,
  });
}

/** Every message loaded, oldest first, as the feed draws them. */
export function roomMessages(data: InfiniteData<RoomMessagePage> | undefined): readonly RoomMessage[] {
  return data === undefined ? [] : [...data.pages].reverse().flatMap((page) => page.messages);
}

/** The feed with `change` applied to its loaded messages. */
export function updateRoomFeed(
  queryClient: QueryClient,
  id: string,
  change: (messages: readonly RoomMessage[]) => readonly RoomMessage[],
): void {
  queryClient.setQueryData<InfiniteData<RoomMessagePage>>(roomKeys.messages(id), (data) =>
    data === undefined ? data : { ...data, pages: data.pages.map((page) => ({ ...page, messages: change(page.messages) })) },
  );
}

/** A message just sent joins the newest page, at its end. */
export function appendRoomMessage(queryClient: QueryClient, id: string, sent: RoomMessage): void {
  queryClient.setQueryData<InfiniteData<RoomMessagePage>>(roomKeys.messages(id), (data) => {
    if (data === undefined) {
      return data;
    }
    const [newest, ...older] = data.pages;
    const first: RoomMessagePage =
      newest === undefined ? { messages: [sent], nextBefore: null } : { ...newest, messages: [...newest.messages, sent] };
    return { ...data, pages: [first, ...older] };
  });
}
