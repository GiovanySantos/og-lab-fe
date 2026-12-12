import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';

/** What a feed last drew: its pages, its height and its newest message. */
interface SeenFeed {
  readonly pages: number;
  readonly height: number;
  readonly lastId: string | undefined;
}

/** Within this many pixels of the end, the reader counts as reading the newest messages. */
const nearBottomPx = 80;

export interface FeedScroll {
  /** A message arrived at the end while the reader was reading further up. */
  readonly unseen: boolean;
  /** Scrolls to the newest message, which clears `unseen`. */
  readonly toBottom: () => void;
}

/**
 * Where a feed's scroll stands after each change: at the bottom when the feed first arrives; in
 * the same place when an older page is added above. A new message at the end scrolls to it when
 * the reader was at the end or sent it (`lastIsOwn`); otherwise the place is kept and `unseen`
 * says so, until the reader reaches the end.
 */
export function useFeedScroll(
  regionRef: RefObject<HTMLElement | null>,
  pages: number,
  lastId: string | undefined,
  count: number,
  lastIsOwn = false,
): FeedScroll {
  const seen = useRef<SeenFeed>({ pages: 0, height: 0, lastId: undefined });
  const [atBottom, setAtBottom] = useState(true);
  const [previousLastId, setPreviousLastId] = useState(lastId);
  const [unseen, setUnseen] = useState(false);

  // Derived during render (React's «storing information from previous renders»), so the button
  // shows in the same paint as the message.
  if (lastId !== previousLastId) {
    setPreviousLastId(lastId);
    if (previousLastId !== undefined && lastId !== undefined && !atBottom && !lastIsOwn) {
      setUnseen(true);
    }
  }
  if (unseen && atBottom) {
    setUnseen(false);
  }

  useEffect(() => {
    const region = regionRef.current;

    if (region === null) {
      return;
    }
    const onScroll = () => {
      setAtBottom(region.scrollHeight - region.scrollTop - region.clientHeight <= nearBottomPx);
    };

    region.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      region.removeEventListener('scroll', onScroll);
    };
  }, [regionRef]);

  useLayoutEffect(() => {
    const region = regionRef.current;

    if (region === null) {
      return;
    }
    const before = seen.current;

    if (before.pages === 0 || (lastId !== before.lastId && pages === before.pages && (atBottom || lastIsOwn))) {
      region.scrollTop = region.scrollHeight;
    } else if (pages > before.pages) {
      region.scrollTop += region.scrollHeight - before.height;
    }
    seen.current = { pages, height: region.scrollHeight, lastId };
  }, [regionRef, pages, lastId, count, atBottom, lastIsOwn]);

  return {
    unseen,
    toBottom: () => {
      const region = regionRef.current;

      if (region !== null) {
        region.scrollTop = region.scrollHeight;
      }
      setAtBottom(true);
    },
  };
}
