import type { MediaWindow } from './meetingView';

export const reducedMotionQuery = '(prefers-reduced-motion: reduce)';

/** The part of the frame host the scroll uses; jsdom has no `scrollIntoView`. */
export interface ScrollTarget {
  readonly scrollIntoView?: ((options: ScrollIntoViewOptions) => void) | undefined;
}

/**
 * Brings the room's host to the top of the viewport, whose height it takes, so Zoom's controls
 * are on screen in a laptop's 625 to 660 px (UX-R N1, owner 2026-11-29). The page calls it once
 * per entry, as the room takes focus, and never on a later status. It only moves the view: focus
 * stays where the room put it. Instant under reduced motion; otherwise one smooth scroll, which
 * shows where the room went and never repeats.
 */
export function revealRoom(host: ScrollTarget, win: MediaWindow): void {
  const reduced = win.matchMedia?.(reducedMotionQuery).matches === true;

  host.scrollIntoView?.({ block: 'start', behavior: reduced ? 'instant' : 'smooth' });
}
