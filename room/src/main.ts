import { type RoomHandshake, type RoomStatus, startHandshake } from './handshake';
import { appOrigin } from './roomConfig';
import { clearSdkStorage } from './sdkStorage';
import { createZoomRoom } from './zoomRoom';

/**
 * Wires the room document: with no checked app origin, outside a frame or without its
 * containers it does nothing at all, so the app's 15 s wait for `ready` ends in its own
 * failure state.
 */
export function startRoom(win: Window, origin: string | null): RoomHandshake | null {
  const root = win.document.getElementById('zoom-root');
  const chatAnchor = win.document.getElementById('zoom-chat');

  if (origin === null || win.parent === win || root === null || chatAnchor === null) {
    return null;
  }

  const clearStorage = (): void => {
    clearSdkStorage(win);
  };
  const report = (status: RoomStatus): void => {
    handshake.postStatus(status);
  };
  const room = createZoomRoom({
    root,
    chatAnchor,
    leaveUrl: new URL('/left.html', win.location.origin).href,
    report,
    clearStorage,
  });
  // The SDK leaves on unload (leaveOnPageUnload); its keys go with the document too. This is
  // the mechanism that ends a session: the app removes the frame right after it posts
  // `leave`, so `room.leave()` below is best-effort and may not finish (CR-M3).
  win.addEventListener('pagehide', clearStorage);

  const handshake = startHandshake({
    appOrigin: origin,
    self: win,
    parent: win.parent,
    onJoin: (request) => {
      void room.join(request);
    },
    onLeave: () => {
      void room.leave();
    },
  });

  return handshake;
}

startRoom(window, appOrigin());
