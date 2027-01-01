import type { RouteObject } from 'react-router';

import { liveRoomRoutePath } from './api/liveRoomPaths';

/**
 * The live class room, `/academia/ao-vivo/:classId` (contracts/academy-live/v1/), inside the
 * signed-in shell. Its own chunk: only a person who enters a class loads the room.
 */
export const liveRoomRoute: RouteObject = {
  path: liveRoomRoutePath,
  lazy: async () => ({ Component: (await import('./LiveRoomPage')).LiveRoomPage }),
};
