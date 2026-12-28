import { useEffect } from 'react';

/** How many mounted screens ask for the phone's full screen at once. */
let holders = 0;

/**
 * Below `md`, a conversation (an open diary, a discussion, a Comunidade tab, a voice room) takes
 * the whole window: while `active`, `html[data-phone-full]` hides the shell's top bar and tab bar
 * there (the `phone-full` variant), so the screen's own bar and its text box are all that frame
 * the feed (owner, 2026-12-28). From `md` the attribute changes nothing.
 */
export function usePhoneFullScreen(active: boolean): void {
  useEffect(() => {
    if (!active) {
      return undefined;
    }
    holders += 1;
    document.documentElement.setAttribute('data-phone-full', '');
    return () => {
      holders -= 1;
      if (holders === 0) {
        document.documentElement.removeAttribute('data-phone-full');
      }
    };
  }, [active]);
}
