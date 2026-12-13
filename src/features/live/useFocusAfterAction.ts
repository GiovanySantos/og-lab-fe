import { type RefObject, useLayoutEffect, useRef } from 'react';

import { focusIsLost } from './useLiveRoom';

/**
 * The page's button went away (a refusal, a class that ended…) and took focus with it: focus
 * goes to the heading, never to <body>. Opening the room is not such a case, since the frame
 * takes focus next (CR-M1, A11Y-M1).
 */
export function useFocusAfterAction(
  hasAction: boolean,
  roomOpen: boolean,
  headingRef: RefObject<HTMLElement | null>,
): void {
  const hadAction = useRef(hasAction);

  useLayoutEffect(() => {
    const dropped = hadAction.current && !hasAction;

    hadAction.current = hasAction;
    if (dropped && !roomOpen && focusIsLost()) {
      headingRef.current?.focus();
    }
  }, [hasAction, roomOpen, headingRef]);
}
