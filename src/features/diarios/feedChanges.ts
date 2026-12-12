import type { InfiniteData } from '@tanstack/react-query';

import type { FeedChanges } from './api/diaryFields';

/** What a feed's message needs for its changes to be merged: the members' and the public shape. */
export interface FeedItem {
  readonly id: string;
  readonly createdAt: string;
}

/** A page of a feed, oldest first, as both feeds load it. */
export interface FeedPage<T extends FeedItem> {
  readonly messages: readonly T[];
  readonly nextBefore: string | null;
}

const byTime = (a: FeedItem, b: FeedItem) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);

/**
 * The loaded feed with `changes` applied (`contracts/diaries/v1/`, readings chosen 15), and the
 * messages it did not hold before. A deleted id leaves whatever page holds it; an id the feed
 * never held is ignored. A posted or edited message replaces the one it holds; one it does not
 * hold joins the newest page, in order, unless it is older than the newest page while older
 * pages exist: it then belongs to a page not loaded, which reads it when it loads.
 */
export function mergeFeedChanges<T extends FeedItem>(
  data: InfiniteData<FeedPage<T>>,
  changes: Pick<FeedChanges<T>, 'messages' | 'deletedIds'>,
): { readonly data: InfiniteData<FeedPage<T>>; readonly added: readonly T[] } {
  const deleted = new Set(changes.deletedIds);
  const held = new Set(data.pages.flatMap((page) => page.messages.map((message) => message.id)));
  const updated = new Map(changes.messages.filter((message) => held.has(message.id)).map((message) => [message.id, message]));
  const pages = data.pages.map((page) => ({
    ...page,
    messages: page.messages
      .filter((message) => !deleted.has(message.id))
      .map((message) => updated.get(message.id) ?? message),
  }));
  const [newest, ...older] = pages;
  const oldestNewest = newest?.messages[0];
  const hasOlder = older.length > 0 || (newest !== undefined && newest.nextBefore !== null);
  const added = changes.messages.filter(
    (message) =>
      !held.has(message.id) && !deleted.has(message.id) && (!hasOlder || oldestNewest === undefined || byTime(message, oldestNewest) >= 0),
  );

  if (newest === undefined || added.length === 0) {
    return { data: { ...data, pages }, added };
  }
  return {
    data: { ...data, pages: [{ ...newest, messages: [...newest.messages, ...added].sort(byTime) }, ...older] },
    added,
  };
}

/**
 * How long a visible feed waits before it asks again, from how long it has gone without a
 * change: every 5 s for 2 minutes, then 15 s until 5 minutes, 30 s until 10 minutes, then 60 s.
 */
export function freshnessDelayMs(idleMs: number): number {
  if (idleMs < 2 * 60_000) {
    return 5_000;
  }
  if (idleMs < 5 * 60_000) {
    return 15_000;
  }
  return idleMs < 10 * 60_000 ? 30_000 : 60_000;
}

/** After a failure (a 429, a 5xx, no network), the next try waits this long. */
export const freshnessRetryMs = 60_000;

/** What a screen reader hears when messages arrive in an open feed. */
export function arrivedText(count: number): string {
  return count === 1 ? '1 nova mensagem.' : `${String(count)} novas mensagens.`;
}
