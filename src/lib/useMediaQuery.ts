import { useSyncExternalStore } from 'react';

/** The part of `window` read here; `matchMedia` is missing in some test environments. */
interface MediaWindow {
  readonly matchMedia?: ((query: string) => MediaQueryList) | undefined;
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
      list?.addEventListener('change', onChange);
      return () => {
        list?.removeEventListener('change', onChange);
      };
    },
    () => media.matchMedia?.(query).matches ?? fallback,
  );
}
