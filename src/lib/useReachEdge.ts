import { type RefObject, useEffect, useEffectEvent } from 'react';

/**
 * Calls `onReach` whenever `target` comes into view, inside `root` (a scroll region) or the
 * window, while `enabled`: the list's next page as it scrolls down, the feed's older messages
 * as it scrolls up. `margin` starts it a little before the edge. A new `generation` (the pages
 * loaded) observes again, so a page that did not fill the region still leads to the next one.
 * Without `IntersectionObserver` nothing loads by itself.
 */
export function useReachEdge(
  target: RefObject<Element | null>,
  onReach: () => void,
  {
    enabled,
    root,
    margin = '160px',
    generation = 0,
  }: {
    readonly enabled: boolean;
    readonly root?: RefObject<Element | null>;
    readonly margin?: string;
    readonly generation?: number;
  },
): void {
  const reach = useEffectEvent(onReach);

  useEffect(() => {
    const element = target.current;

    if (!enabled || element === null || typeof IntersectionObserver !== 'function') {
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          reach();
        }
      },
      { root: root?.current ?? null, rootMargin: margin },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [enabled, target, root, margin, generation]);
}
