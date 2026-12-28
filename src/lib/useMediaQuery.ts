import { useSyncExternalStore } from 'react';

/**
 * The part of a `MediaQueryList` read here. Safari before 14 has only `addListener`, and some
 * test environments neither, so both are optional.
 */
interface MediaList {
  readonly matches: boolean;
  readonly addEventListener?: ((type: 'change', listener: () => void) => void) | undefined;
  readonly removeEventListener?: ((type: 'change', listener: () => void) => void) | undefined;
  readonly addListener?: ((listener: () => void) => void) | undefined;
  readonly removeListener?: ((listener: () => void) => void) | undefined;
}

/** The part of `window` read here; `matchMedia` is missing in some test environments. */
interface MediaWindow {
  readonly matchMedia?: ((query: string) => MediaList) | undefined;
}

/**
 * Whether `query` matches now, following its changes. Where the browser cannot tell
 * (no `matchMedia`), `fallback`.
 */
export function useMediaQuery(query: string, fallback: boolean): boolean {
  const media: MediaWindow = window;

  return useSyncExternalStore(
    (onChange) => {
      const list = media.matchMedia?.(query);
      if (list?.addEventListener !== undefined) {
        list.addEventListener('change', onChange);
        return () => {
          list.removeEventListener?.('change', onChange);
        };
      }
      list?.addListener?.(onChange);
      return () => {
        list?.removeListener?.(onChange);
      };
    },
    () => media.matchMedia?.(query).matches ?? fallback,
  );
}
