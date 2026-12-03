import { createContext, use } from 'react';

import type { MeetingClientFactory } from './meetingClient';

/**
 * The live page's meeting client: the room client built from the checked room origin in
 * `App.tsx`, the fake in tests and `?meeting=` in development, or `null` without a valid
 * room origin, so the page sends no join and shows its room failure.
 */
export const MeetingClientContext = createContext<MeetingClientFactory | null>(null);

export function useMeetingClientFactory(): MeetingClientFactory | null {
  return use(MeetingClientContext);
}
