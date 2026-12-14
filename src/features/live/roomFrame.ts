import { type RefObject, useLayoutEffect } from 'react';

import { inertOutside } from './inertOutside';

/**
 * The kit's ring, on the frame's host since the frame cannot draw it, and no engine matches
 * iframe:focus-visible (T9): the room client marks the host while focus that came from the
 * keyboard is in the frame (frameFocusRing.ts). Client View draws it inside the screen's edge.
 */
export const frameRing = 'data-frame-focus-visible:outline-2 data-frame-focus-visible:outline-og-gold';

/** On a phone or tablet the band and Zoom's Client View cover the viewport. */
export const clientLayerClasses = 'fixed inset-0 z-50 flex flex-col bg-plant-black';

export const clientHostClasses = `min-h-0 flex-1 ${frameRing} data-frame-focus-visible:-outline-offset-2`;

/**
 * Client View is modal: the rest of the page is inert while it is open, the band and the frame
 * outside it. A layout effect, so its cleanup runs inside the commit that closes the room,
 * before focus moves to the page's heading.
 */
export function useInertOutside(layerRef: RefObject<HTMLElement | null>, active: boolean): void {
  useLayoutEffect(() => {
    const layer = layerRef.current;

    return active && layer !== null ? inertOutside(layer) : undefined;
  }, [layerRef, active]);
}
