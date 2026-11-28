import { type MessagePeer, statusMessage } from './handshake';
import { appOrigin } from './roomConfig';
import { type StorageWindow, clearSdkStorage } from './sdkStorage';

/** The page Client View loads after leaving: `leaveUrl` is `<room origin>/left.html`. */
export interface LeftWindow extends MessagePeer, StorageWindow {
  readonly parent: MessagePeer;
}

/** Clears the SDK's keys, then tells the app the room closed, to its exact origin only. */
export function closeRoom(win: LeftWindow, origin: string | null): void {
  clearSdkStorage(win);
  if (origin !== null && win.parent !== win) {
    win.parent.postMessage(statusMessage('closed'), origin);
  }
}

closeRoom(window, appOrigin());
