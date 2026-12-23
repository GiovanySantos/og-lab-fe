import { type InfiniteData, type QueryClient, useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';

import { requestJson } from '../../../lib/http';
import { withQuery } from '../../diarios/api/diaryDates';
import { discussionPaths } from './discussionPaths';
import {
  type Discussion,
  type DiscussionFeedChanges,
  type DiscussionMessage,
  type DiscussionMessagePage,
  type DiscussionPage,
  type DiscussionStatus,
  type Forum,
  parseDiscussionBody,
  parseDiscussionChanges,
  parseDiscussionMessageBody,
  parseDiscussionMessagePage,
  parseDiscussionPage,
  parseForumsBody,
  parseNoContent,
  parsePinnedDiscussions,
} from './discussionsContract';

/** The list filters of the contract: «Todas», «Sem resposta», «Resolvidas», «Minhas». */
export type DiscussionFilter = 'all' | 'unanswered' | 'resolved' | 'mine';

/** What a list asks for: a forum (or every forum), a topic of it, a filter and a search. */
export interface DiscussionQuery {
  readonly forum: string | null;
  readonly topic: string | null;
  readonly filter: DiscussionFilter;
  readonly q: string;
}

export const discussionKeys = {
  all: ['discussions'] as const,
  forums: ['discussions', 'forums'] as const,
  lists: ['discussions', 'list'] as const,
  list: (query: DiscussionQuery) => ['discussions', 'list', query.forum, query.topic, query.filter, query.q] as const,
  pinned: ['discussions', 'pinned'] as const,
  discussion: (id: string) => ['discussions', 'discussion', id] as const,
  messages: (id: string) => ['discussions', 'messages', id] as const,
  feedVersion: (id: string) => ['discussions', 'feed-version', id] as const,
};

/** The first page of a list or a feed: no cursor. */
const firstPage: string | null = null;

/** Writes are never cancelled from the screen: once sent, their answer always lands. */
function writeSignal(): AbortSignal {
  return new AbortController().signal;
}

function listPath(query: DiscussionQuery, cursor: string | null): string {
  return withQuery(discussionPaths.list, {
    forum: query.forum,
    topic: query.forum === null ? null : query.topic,
    filter: query.filter === 'all' ? null : query.filter,
    q: query.q,
    cursor,
  });
}

/** The forums the reader may view, with their topics. */
export function useForums() {
  return useQuery({
    queryKey: discussionKeys.forums,
    queryFn: ({ signal }) => requestJson('GET', discussionPaths.forums, { parse: parseForumsBody, signal }),
  });
}

/** A list, a page at a time as it scrolls: featured first in a forum, then the newest activity. */
export function useDiscussionList(query: DiscussionQuery, enabled = true) {
  return useInfiniteQuery({
    queryKey: discussionKeys.list(query),
    enabled,
    initialPageParam: firstPage,
    queryFn: ({ pageParam, signal }) =>
      requestJson('GET', listPath(query, pageParam), { parse: parseDiscussionPage, signal }),
    getNextPageParam: (page: DiscussionPage) => page.nextCursor,
  });
}

/** The reader's pinned discussions, the most recently pinned first (Início, «Feeds fixados»). */
export function usePinnedDiscussions() {
  return useQuery({
    queryKey: discussionKeys.pinned,
    queryFn: ({ signal }) => discussionsApi.pinned(signal),
  });
}

export function useDiscussion(id: string) {
  return useQuery({
    queryKey: discussionKeys.discussion(id),
    queryFn: ({ signal }) => discussionsApi.read(id, signal),
  });
}

/** The feed, the newest page first; as Diários', it reads the `feedVersion` before the newest page. */
export function useDiscussionMessages(id: string) {
  const queryClient = useQueryClient();

  return useInfiniteQuery({
    queryKey: discussionKeys.messages(id),
    initialPageParam: firstPage,
    queryFn: async ({ pageParam, signal }) => {
      if (pageParam === firstPage) {
        const { feedVersion } = await discussionsApi.changes(id, null, signal);
        queryClient.setQueryData(discussionKeys.feedVersion(id), feedVersion);
      }
      return requestJson('GET', withQuery(discussionPaths.messages(id), { before: pageParam }), {
        parse: parseDiscussionMessagePage,
        signal,
      });
    },
    getNextPageParam: (page: DiscussionMessagePage) => page.nextBefore,
  });
}

/** Every discussion loaded, in the list's order. */
export function listedDiscussions(data: InfiniteData<DiscussionPage> | undefined): readonly Discussion[] {
  return data === undefined ? [] : data.pages.flatMap((page) => page.discussions);
}

/** Every message loaded, oldest first, as the feed draws them. */
export function feedMessages(data: InfiniteData<DiscussionMessagePage> | undefined): readonly DiscussionMessage[] {
  return data === undefined ? [] : [...data.pages].reverse().flatMap((page) => page.messages);
}

export interface DiscussionDraft {
  readonly forumId: string;
  readonly topicIds: readonly string[];
  readonly title: string;
  /** `""` beside an image. */
  readonly text: string;
  /** A pending `message` image of media v1 the opening message carries (readings chosen 15), or `null`. */
  readonly imageId: string | null;
}

/** The moderation flags and forum a `PUT .../moderation` saves, the current values for what stays. */
export interface DiscussionModeration {
  readonly locked: boolean;
  readonly featured: boolean;
  readonly forumId: string;
}

export const discussionsApi = {
  read: (id: string, signal: AbortSignal): Promise<Discussion> =>
    requestJson('GET', discussionPaths.discussion(id), { parse: parseDiscussionBody, signal }),
  pinned: (signal: AbortSignal): Promise<readonly Discussion[]> =>
    requestJson('GET', discussionPaths.pinned, { parse: parsePinnedDiscussions, signal }),
  changes: (id: string, since: string | null, signal: AbortSignal): Promise<DiscussionFeedChanges> =>
    requestJson('GET', withQuery(discussionPaths.changes(id), { since }), { parse: parseDiscussionChanges, signal }),
  create: ({ imageId, ...fields }: DiscussionDraft): Promise<Discussion> =>
    requestJson('POST', discussionPaths.list, {
      body: imageId === null ? fields : { ...fields, imageId },
      parse: parseDiscussionBody,
      signal: writeSignal(),
    }),
  remove: (id: string): Promise<null> =>
    requestJson('DELETE', discussionPaths.discussion(id), { parse: parseNoContent, signal: writeSignal() }),
  setStatus: (id: string, status: DiscussionStatus, answerMessageId: string | null): Promise<Discussion> =>
    requestJson('PUT', discussionPaths.status(id), {
      body: { status, answerMessageId },
      parse: parseDiscussionBody,
      signal: writeSignal(),
    }),
  pin: (id: string, pinned: boolean): Promise<Discussion> =>
    requestJson('PUT', discussionPaths.pin(id), { body: { pinned }, parse: parseDiscussionBody, signal: writeSignal() }),
  markRead: (id: string): Promise<null> =>
    requestJson('POST', discussionPaths.read(id), { parse: parseNoContent, signal: writeSignal() }),
  /** Posts a reply; with `imageId`, a pending `message` image of media v1 it attaches (readings chosen 15). */
  send: (id: string, text: string, imageId: string | null = null): Promise<DiscussionMessage> =>
    requestJson('POST', discussionPaths.messages(id), {
      body: imageId === null ? { text } : { text, imageId },
      parse: parseDiscussionMessageBody,
      signal: writeSignal(),
    }),
  edit: (id: string, messageId: string, text: string): Promise<DiscussionMessage> =>
    requestJson('PUT', discussionPaths.message(id, messageId), {
      body: { text },
      parse: parseDiscussionMessageBody,
      signal: writeSignal(),
    }),
  deleteMessage: (id: string, messageId: string): Promise<null> =>
    requestJson('DELETE', discussionPaths.message(id, messageId), { parse: parseNoContent, signal: writeSignal() }),
  moderate: (discussion: Discussion, change: Partial<DiscussionModeration>): Promise<Discussion> =>
    requestJson('PUT', discussionPaths.moderation(discussion.id), {
      body: {
        locked: change.locked ?? discussion.locked,
        featured: change.featured ?? discussion.featured,
        forumId: change.forumId ?? discussion.forum.id,
        expectedUpdatedAt: discussion.updatedAt,
      },
      parse: parseDiscussionBody,
      signal: writeSignal(),
    }),
  removeByModeration: (id: string, reason: string): Promise<null> =>
    requestJson('POST', discussionPaths.removal(id), { body: { reason }, parse: parseNoContent, signal: writeSignal() }),
  removeMessage: (id: string, messageId: string, reason: string): Promise<null> =>
    requestJson('POST', discussionPaths.messageRemoval(id, messageId), {
      body: { reason },
      parse: parseNoContent,
      signal: writeSignal(),
    }),
  report: (id: string, messageId: string): Promise<null> =>
    requestJson('POST', discussionPaths.reports(id, messageId), { parse: parseNoContent, signal: writeSignal() }),
};

/** A discussion the server answered with: its own reading and every list that holds it. */
export function storeDiscussion(queryClient: QueryClient, updated: Discussion): void {
  queryClient.setQueryData(discussionKeys.discussion(updated.id), updated);
  queryClient.setQueriesData<InfiniteData<DiscussionPage>>({ queryKey: discussionKeys.lists }, (data) =>
    data === undefined
      ? data
      : {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            discussions: page.discussions.map((item) => (item.id === updated.id ? updated : item)),
          })),
        },
  );
}

/** A deleted discussion leaves the cache at once; the forums and lists read again. */
export function dropDiscussion(queryClient: QueryClient, id: string): void {
  queryClient.removeQueries({ queryKey: discussionKeys.discussion(id) });
  queryClient.removeQueries({ queryKey: discussionKeys.messages(id) });
  void queryClient.invalidateQueries({ queryKey: discussionKeys.lists });
  void queryClient.invalidateQueries({ queryKey: discussionKeys.forums });
}

/** The feed with `change` applied to its loaded messages. */
export function updateFeed(
  queryClient: QueryClient,
  id: string,
  change: (messages: readonly DiscussionMessage[]) => readonly DiscussionMessage[],
): void {
  queryClient.setQueryData<InfiniteData<DiscussionMessagePage>>(discussionKeys.messages(id), (data) =>
    data === undefined
      ? data
      : { ...data, pages: data.pages.map((page) => ({ ...page, messages: change(page.messages) })) },
  );
}

/** A message just sent joins the newest page, at its end. */
export function appendMessage(queryClient: QueryClient, id: string, sent: DiscussionMessage): void {
  queryClient.setQueryData<InfiniteData<DiscussionMessagePage>>(discussionKeys.messages(id), (data) => {
    if (data === undefined) {
      return data;
    }
    const [newest, ...older] = data.pages;
    const first: DiscussionMessagePage =
      newest === undefined ? { messages: [sent], nextBefore: null } : { ...newest, messages: [...newest.messages, sent] };
    return { ...data, pages: [first, ...older] };
  });
}

/** The forum named `id` among those the reader may view. */
export function findForum(forums: readonly Forum[] | undefined, id: string | undefined): Forum | undefined {
  return forums?.find((forum) => forum.id === id);
}
