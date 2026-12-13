import { useMutation } from '@tanstack/react-query';

import type { MeetingEntry } from './meetingClient';

/** Above the backend's own 15 s deadline, so its 503 arrives before the app gives up. */
export const entranceTimeoutMs = 20_000;

/** How a page gets into the room: a member's join or the teacher's start. */
export interface RoomEntrance<Refusal extends string> {
  /** Asks the API for the entry; `signal` aborts when the page leaves before the answer. */
  readonly request: (signal: AbortSignal) => Promise<MeetingEntry>;
  /** Why it failed, besides a class that is gone and a session that ended. */
  readonly refusalOf: (error: Error) => Refusal;
  /** Whether the refusal says that the list on screen is out of date. */
  readonly outdates: (refusal: Refusal) => boolean;
}

interface EntryVariables {
  readonly request: (signal: AbortSignal) => Promise<MeetingEntry>;
  readonly signal: AbortSignal;
}

/**
 * The entry request. It is never retried, since each try may register the student at Zoom again
 * or ask for another host key; it is sent even when the browser reports offline, and its result
 * is not cached. The body goes straight to `handOff` and the mutation returns nothing, so the
 * signature, the passcode and the keys never reach React state or the mutation cache.
 */
export function useRoomEntry(handOff: (entry: MeetingEntry) => void) {
  return useMutation({
    mutationFn: async ({ request, signal }: EntryVariables): Promise<void> => {
      handOff(await request(signal));
    },
    retry: false,
    networkMode: 'always',
    gcTime: 0,
  });
}
