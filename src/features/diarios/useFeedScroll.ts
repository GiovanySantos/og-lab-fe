import { type RefObject, useLayoutEffect, useRef } from 'react';

/** What a feed last drew: its pages, its height and its newest message. */
interface SeenFeed {
  readonly pages: number;
  readonly height: number;
  readonly lastId: string | undefined;
}

/**
 * Where a feed's scroll stands after each change: at the bottom when the feed first arrives and
 * when a new message joins its end; in the same place when an older page is added above.
 */
export function useFeedScroll(
  regionRef: RefObject<HTMLElement | null>,
  pages: number,
  lastId: string | undefined,
  count: number,
): void {
  const seen = useRef<SeenFeed>({ pages: 0, height: 0, lastId: undefined });

  useLayoutEffect(() => {
    const region = regionRef.current;

    if (region === null) {
      return;
    }
    const before = seen.current;

    if (before.pages === 0 || (lastId !== before.lastId && pages === before.pages)) {
      region.scrollTop = region.scrollHeight;
    } else if (pages > before.pages) {
      region.scrollTop += region.scrollHeight - before.height;
    }
    seen.current = { pages, height: region.scrollHeight, lastId };
  }, [regionRef, pages, lastId, count]);
}
