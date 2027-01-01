/** The room's routes of `contracts/academy-live/v1/`, on the app's own origin, and the page's path. */
export const liveRoomPaths = {
  ticket: (classId: string) => `/academy/live/${encodeURIComponent(classId)}/ticket`,
  /** The room's socket: the same origin, `ws:` or `wss:` as the page. */
  socket: (origin: string, classId: string, ticketId: string) => {
    const url = new URL('/academy/live/socket', origin);

    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    url.searchParams.set('class', classId);
    url.searchParams.set('ticket', ticketId);
    return url.toString();
  },
} as const;

/** The app's route of a class's room (Academia contract, section 6). */
export const liveRoomRoutePath = 'academia/ao-vivo/:classId';

export function liveRoomPagePath(classId: string): string {
  return `/academia/ao-vivo/${encodeURIComponent(classId)}`;
}

/** Where the room leads back to: the Academia's entrance. */
export const academiaPath = '/academia';
