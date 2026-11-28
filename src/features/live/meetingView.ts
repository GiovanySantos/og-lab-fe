import type { MeetingView } from './meetingClient';

/** Phones and tablets, iPadOS included: a coarse pointer and no hover (Q2, A22). */
export const touchDeviceQuery = '(hover: none) and (pointer: coarse)';

/** The part of `window` the choice reads; `matchMedia` is missing in some test environments. */
export interface MediaWindow {
  readonly matchMedia?: ((query: string) => { readonly matches: boolean }) | undefined;
}

/** Picked at the click: Client View on a touch device, Component View anywhere else. */
export function pickMeetingView(win: MediaWindow): MeetingView {
  return win.matchMedia?.(touchDeviceQuery).matches === true ? 'client' : 'component';
}
