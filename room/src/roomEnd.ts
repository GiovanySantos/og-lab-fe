import type { RoomStatus } from './handshake';

const finalStatuses: ReadonlySet<RoomStatus> = new Set<RoomStatus>([
  'closed',
  'load-failed',
  'join-failed',
  'expired',
  'other-meeting-running',
]);

/** A status after which the room reports nothing more. */
export function isFinalRoomStatus(status: RoomStatus): boolean {
  return finalStatuses.has(status);
}

/**
 * The room's only key of its own. It holds no data, only that the room already told the app
 * how the session ended, so `left.html`, which Client View loads in the same frame after a
 * refusal as after a leave, does not post a `closed` on top of an `expired` (H1).
 * `sessionStorage` is shared by the frame's documents on the room's origin.
 */
const endedKey = 'oglab-room-ended';

export type SessionWindow = Pick<Window, 'sessionStorage'>;

export function noteRoomEnded(win: SessionWindow): void {
  withSession(win, (storage) => {
    storage.setItem(endedKey, '1');
  });
}

/** A new room document starts afresh, whatever an earlier frame in this tab left. */
export function forgetRoomEnded(win: SessionWindow): void {
  withSession(win, (storage) => {
    storage.removeItem(endedKey);
  });
}

/** Whether the room already reported its end, forgetting it in the same step. */
export function takeRoomEnded(win: SessionWindow): boolean {
  let ended = false;

  withSession(win, (storage) => {
    ended = storage.getItem(endedKey) === '1';
    storage.removeItem(endedKey);
  });
  return ended;
}

/** A storage the browser blocks holds nothing and takes nothing. */
function withSession(win: SessionWindow, use: (storage: Storage) => void): void {
  try {
    use(win.sessionStorage);
  } catch {
    // Blocked or full: there is nothing to note or to read.
  }
}
