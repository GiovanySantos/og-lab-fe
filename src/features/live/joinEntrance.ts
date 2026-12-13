import { HttpError, postJson } from '../../lib/http';
import { parseJoinResponse } from './liveContract';
import { liveJoinPath } from './livePaths';
import { type RoomEntrance, entranceTimeoutMs } from './roomEntrance';

/** Why the API refused the join (state 7). */
export type JoinRefusal = 'forbidden' | 'not-open' | 'rate-limited' | 'unavailable';

/** A member's way into the room. */
export function joinEntrance(classId: string): RoomEntrance<JoinRefusal> {
  return {
    request: async (signal) => ({
      join: await postJson(liveJoinPath(classId), parseJoinResponse, signal, entranceTimeoutMs),
    }),
    refusalOf,
    outdates: (refusal) => refusal === 'not-open',
  };
}

function refusalOf(error: Error): JoinRefusal {
  switch (error instanceof HttpError ? error.status : undefined) {
    case 403:
      return 'forbidden';
    case 409:
      return 'not-open';
    case 429:
      return 'rate-limited';
    default:
      return 'unavailable';
  }
}
