import { type InfiniteData, type QueryClient, useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';

import { requestJson } from '../../../lib/http';
import { withQuery } from '../../diarios/api/diaryDates';
import { communityPaths } from './communityPaths';
import {
  type CommunityFeedChanges,
  type CommunityMessage,
  type CommunityMessagePage,
  type CommunityTab,
  type ManagedTab,
  type ManagedTabs,
  parseCommunityChanges,
  parseCommunityMessageBody,
  parseCommunityMessagePage,
  parseManagedTabBody,
  parseManagedTabs,
  parseNoContent,
  parsePinnedTabs,
  parseTabBody,
  parseTabsBody,
} from './communityContract';

export const communityKeys = {
  all: ['community'] as const,
  tabs: ['community', 'tabs'] as const,
  pinned: ['community', 'pinned'] as const,
  tab: (tabId: string) => ['community', 'tab', tabId] as const,
  messages: (tabId: string) => ['community', 'messages', tabId] as const,
  feedVersion: (tabId: string) => ['community', 'feed-version', tabId] as const,
  managed: ['community', 'managed'] as const,
};

/** A new tab's place: an existing group, or a new one by its name (readings chosen 12). */
export type NewTabPlace = { readonly groupId: string } | { readonly groupName: string };

export interface NewTab {
  readonly name: string;
  readonly description: string;
  readonly place: NewTabPlace;
}

/** The first page of a feed: no cursor. */
const firstPage: string | null = null;

/** Writes are never cancelled from the screen: once sent, their answer always lands. */
function writeSignal(): AbortSignal {
  return new AbortController().signal;
}

export const communityApi = {
  tabs: (signal: AbortSignal): Promise<readonly CommunityTab[]> =>
    requestJson('GET', communityPaths.tabs, { parse: parseTabsBody, signal }),
  pinned: (signal: AbortSignal): Promise<readonly CommunityTab[]> =>
    requestJson('GET', communityPaths.pinned, { parse: parsePinnedTabs, signal }),
  tab: (tabId: string, signal: AbortSignal): Promise<CommunityTab> =>
    requestJson('GET', communityPaths.tab(tabId), { parse: parseTabBody, signal }),
  changes: (tabId: string, since: string | null, signal: AbortSignal): Promise<CommunityFeedChanges> =>
    requestJson('GET', withQuery(communityPaths.changes(tabId), { since }), { parse: parseCommunityChanges, signal }),
  pin: (tabId: string, pinned: boolean): Promise<CommunityTab> =>
    requestJson('PUT', communityPaths.pin(tabId), { body: { pinned }, parse: parseTabBody, signal: writeSignal() }),
  markRead: (tabId: string): Promise<null> =>
    requestJson('POST', communityPaths.read(tabId), { parse: parseNoContent, signal: writeSignal() }),
  /** Posts a message; with `imageId`, a pending `message` image of media v1 it attaches (readings chosen 8). */
  send: (tabId: string, text: string, imageId: string | null = null): Promise<CommunityMessage> =>
    requestJson('POST', communityPaths.messages(tabId), {
      body: imageId === null ? { text } : { text, imageId },
      parse: parseCommunityMessageBody,
      signal: writeSignal(),
    }),
  edit: (tabId: string, messageId: string, text: string): Promise<CommunityMessage> =>
    requestJson('PUT', communityPaths.message(tabId, messageId), {
      body: { text },
      parse: parseCommunityMessageBody,
      signal: writeSignal(),
    }),
  deleteMessage: (tabId: string, messageId: string): Promise<null> =>
    requestJson('DELETE', communityPaths.message(tabId, messageId), { parse: parseNoContent, signal: writeSignal() }),
  removeMessage: (tabId: string, messageId: string, reason: string): Promise<null> =>
    requestJson('POST', communityPaths.removal(tabId, messageId), { body: { reason }, parse: parseNoContent, signal: writeSignal() }),
  report: (tabId: string, messageId: string): Promise<null> =>
    requestJson('POST', communityPaths.reports(tabId, messageId), { parse: parseNoContent, signal: writeSignal() }),
  managed: (signal: AbortSignal): Promise<ManagedTabs> =>
    requestJson('GET', communityPaths.managed, { parse: parseManagedTabs, signal }),
  createTab: ({ name, description, place }: NewTab): Promise<ManagedTab> =>
    requestJson('POST', communityPaths.managed, {
      body: 'groupId' in place ? { name, description, groupId: place.groupId } : { name, description, groupName: place.groupName },
      parse: parseManagedTabBody,
      signal: writeSignal(),
    }),
  setArchived: (tabId: string, archived: boolean): Promise<ManagedTab> =>
    requestJson('PUT', communityPaths.archived(tabId), { body: { archived }, parse: parseManagedTabBody, signal: writeSignal() }),
  deleteTab: (tabId: string): Promise<null> =>
    requestJson('DELETE', communityPaths.managedTab(tabId), { parse: parseNoContent, signal: writeSignal() }),
};

/**
 * The admins' list of tabs, asked only for an admin. It only serves the UI: a failure (a session
 * that must confirm its code, an API before these routes) hides the management, and og-lab-be
 * checks the admin on every request.
 */
export function useManagedTabs(enabled: boolean) {
  return useQuery({
    queryKey: communityKeys.managed,
    enabled,
    retry: false,
    queryFn: ({ signal }) => communityApi.managed(signal),
  });
}

/** After a tab is created, archived, brought back or deleted: every list reads again. */
export function refreshManaged(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: communityKeys.all });
}

/** The tabs the reader may view, grouped in the catalogue's order. */
export function useCommunityTabs() {
  return useQuery({ queryKey: communityKeys.tabs, queryFn: ({ signal }) => communityApi.tabs(signal) });
}

/** The reader's pinned tabs, the most recently pinned first (Início, «Feeds fixados»). */
export function usePinnedTabs() {
  return useQuery({ queryKey: communityKeys.pinned, queryFn: ({ signal }) => communityApi.pinned(signal) });
}

/** One tab; nothing is asked while no tab is open. */
export function useCommunityTab(tabId: string | undefined) {
  return useQuery({
    queryKey: communityKeys.tab(tabId ?? ''),
    enabled: tabId !== undefined,
    queryFn: ({ signal }) => communityApi.tab(tabId ?? '', signal),
  });
}

/** The feed, the newest page first; as Diários', it reads the `feedVersion` before the newest page. */
export function useCommunityMessages(tabId: string) {
  const queryClient = useQueryClient();

  return useInfiniteQuery({
    queryKey: communityKeys.messages(tabId),
    initialPageParam: firstPage,
    queryFn: async ({ pageParam, signal }) => {
      if (pageParam === firstPage) {
        const { feedVersion } = await communityApi.changes(tabId, null, signal);
        queryClient.setQueryData(communityKeys.feedVersion(tabId), feedVersion);
      }
      return requestJson('GET', withQuery(communityPaths.messages(tabId), { before: pageParam }), {
        parse: parseCommunityMessagePage,
        signal,
      });
    },
    getNextPageParam: (page: CommunityMessagePage) => page.nextBefore,
  });
}

/** Every message loaded, oldest first, as the feed draws them. */
export function feedMessages(data: InfiniteData<CommunityMessagePage> | undefined): readonly CommunityMessage[] {
  return data === undefined ? [] : [...data.pages].reverse().flatMap((page) => page.messages);
}

/** A tab the server answered with: its own reading and the list that holds it. */
export function storeTab(queryClient: QueryClient, updated: CommunityTab): void {
  queryClient.setQueryData(communityKeys.tab(updated.id), updated);
  queryClient.setQueryData<readonly CommunityTab[]>(communityKeys.tabs, (tabs) =>
    tabs?.map((item) => (item.id === updated.id ? updated : item)),
  );
}

/** The feed with `change` applied to its loaded messages. */
export function updateFeed(
  queryClient: QueryClient,
  tabId: string,
  change: (messages: readonly CommunityMessage[]) => readonly CommunityMessage[],
): void {
  queryClient.setQueryData<InfiniteData<CommunityMessagePage>>(communityKeys.messages(tabId), (data) =>
    data === undefined ? data : { ...data, pages: data.pages.map((page) => ({ ...page, messages: change(page.messages) })) },
  );
}

/** A message just sent joins the newest page, at its end. */
export function appendMessage(queryClient: QueryClient, tabId: string, sent: CommunityMessage): void {
  queryClient.setQueryData<InfiniteData<CommunityMessagePage>>(communityKeys.messages(tabId), (data) => {
    if (data === undefined) {
      return data;
    }
    const [newest, ...older] = data.pages;
    const first: CommunityMessagePage =
      newest === undefined ? { messages: [sent], nextBefore: null } : { ...newest, messages: [...newest.messages, sent] };
    return { ...data, pages: [first, ...older] };
  });
}

/** The tabs and the open tab read again: their last message and dot follow the feed. */
export function refreshTabs(queryClient: QueryClient, tabId: string): void {
  void queryClient.invalidateQueries({ queryKey: communityKeys.tabs });
  void queryClient.invalidateQueries({ queryKey: communityKeys.tab(tabId) });
}
