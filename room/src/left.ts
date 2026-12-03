import { type MessagePeer, statusMessage } from './handshake';
import { type SessionWindow, takeRoomEnded } from './roomEnd';
import { appOrigin } from './roomConfig';
import { type StorageWindow, clearSdkStorage } from './sdkStorage';

/** The page Client View loads after leaving: `leaveUrl` is `<room origin>/left.html`. */
export interface LeftWindow extends MessagePeer, StorageWindow, SessionWindow {
  readonly parent: MessagePeer;
}

/**
 * Clears the SDK's keys, then tells the app the room closed, to its exact origin only. Zoom
 * also loads this page after refusing the join, and then the room has already reported its
 * end (`expired` or `join-failed`), so nothing is posted on top of it (H1).
 */
export function closeRoom(win: LeftWindow, origin: string | null): void {
  clearSdkStorage(win);

  const alreadyReported = takeRoomEnded(win);

  if (origin !== null && win.parent !== win && !alreadyReported) {
    win.parent.postMessage(statusMessage('closed'), origin);
  }
}

closeRoom(window, appOrigin());
