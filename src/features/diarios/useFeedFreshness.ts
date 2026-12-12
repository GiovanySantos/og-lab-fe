import { type InfiniteData, type QueryKey, useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent } from 'react';

import type { FeedChanges } from './api/diaryFields';
import { type FeedItem, type FeedPage, freshnessDelayMs, freshnessRetryMs, mergeFeedChanges } from './feedChanges';

interface FeedFreshnessOptions<T extends FeedItem> {
  /** The feed's infinite query, and where its loader keeps the `feedVersion` it read. */
  readonly feedKey: QueryKey;
  readonly versionKey: QueryKey;
  /** Asks only while the feed is loaded and on screen. */
  readonly enabled: boolean;
  readonly fetchChanges: (since: string, signal: AbortSignal) => Promise<FeedChanges<T>>;
  /** The diary is gone or no longer readable: the feed stops asking. */
  readonly isGone: (error: unknown) => boolean;
  readonly onGone: () => void;
  /** Messages someone else posted joined the feed (not the reader's own, which it already holds). */
  readonly onArrived?: (count: number) => void;
}

/**
 * Keeps an open feed up to date (`contracts/diaries/v1/`, readings chosen 15): while the page is
 * visible it asks what changed since the `feedVersion` it holds and merges the answer into the
 * loaded pages, every 5 s right after a change and up to every 60 s when nothing happens
 * (`freshnessDelayMs`). A hidden page asks nothing; on its return it asks at once. A reset reads
 * the feed again; a gone diary stops it; any other failure waits a minute.
 */
export function useFeedFreshness<T extends FeedItem>(options: FeedFreshnessOptions<T>): void {
  const queryClient = useQueryClient();
  const { enabled, feedKey, versionKey } = options;

  /** One ask; answers how long to wait for the next, or `null` to stop. */
  const ask = useEffectEvent(async (signal: AbortSignal, idleSince: { at: number }): Promise<number | null> => {
    const since = queryClient.getQueryData<string>(versionKey);

    // A page loading, or the feed read again, would overwrite a merge: ask once it settles.
    if (since === undefined || queryClient.isFetching({ queryKey: feedKey }) > 0) {
      return 1_000;
    }
    try {
      const changes = await options.fetchChanges(since, signal);

      if (queryClient.getQueryData<string>(versionKey) !== since) {
        return 1_000;
      }
      if (changes.reset) {
        idleSince.at = Date.now();
        await queryClient.resetQueries({ queryKey: feedKey });
        return freshnessDelayMs(0);
      }

      const current = queryClient.getQueryData<InfiniteData<FeedPage<T>>>(feedKey);

      if (current !== undefined && (changes.messages.length > 0 || changes.deletedIds.length > 0)) {
        const merged = mergeFeedChanges(current, changes);

        queryClient.setQueryData(feedKey, merged.data);
        idleSince.at = Date.now();
        if (merged.added.length > 0) {
          options.onArrived?.(merged.added.length);
        }
      }
      queryClient.setQueryData(versionKey, changes.feedVersion);
      return freshnessDelayMs(Date.now() - idleSince.at);
    } catch (error) {
      if (signal.aborted) {
        return null;
      }
      if (options.isGone(error)) {
        options.onGone();
        return null;
      }
      return freshnessRetryMs;
    }
  });

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const idleSince = { at: Date.now() };
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | null = null;

    const stop = () => {
      clearTimeout(timer);
      controller?.abort();
      controller = null;
    };
    const schedule = (delay: number) => {
      stop();
      if (document.visibilityState === 'hidden') {
        return;
      }
      timer = setTimeout(() => {
        const own = new AbortController();

        controller = own;
        void ask(own.signal, idleSince).then((next) => {
          if (controller === own) {
            controller = null;
            if (next !== null) {
              schedule(next);
            }
          }
        });
      }, delay);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        stop();
      } else {
        schedule(0);
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    schedule(freshnessDelayMs(0));
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      stop();
    };
  }, [enabled]);
}
