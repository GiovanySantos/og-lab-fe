import { isRecord } from '../../lib/json';
import { type FrameRing, followFrameFocus, trackInputModality } from './frameFocusRing';
import {
  type FinalMeetingStatus,
  type MeetingClient,
  type MeetingClientFactory,
  type MeetingJoinRequest,
  type MeetingStatus,
  isFinalStatus,
  meetingStatuses,
} from './meetingClient';

/** No `ready` this long after the frame is set up: the room failed to load (state 9). */
export const roomReadyTimeoutMs = 15_000;

/** No `waiting` or `connected` this long after the `join` is posted: the room failed (M4). */
export const roomConnectTimeoutMs = 60_000;

/** Per Zoom's post on the Meeting SDK in an iFrame (L7); the sandbox never allows top navigation. */
export const roomFrameAttributes = {
  title: 'Sala da aula ao vivo',
  sandbox: 'allow-scripts allow-same-origin',
  allow: 'camera; microphone; display-capture; autoplay; fullscreen',
  referrerPolicy: 'no-referrer',
} as const;

export interface RoomMeetingClientOptions {
  /** The checked room origin: the frame's only address, every post's target, the only sender heard. */
  readonly roomOrigin: string;
  readonly host: HTMLElement;
  readonly readyTimeoutMs?: number;
  readonly connectTimeoutMs?: number;
}

type RoomMessage = { readonly type: 'ready' } | { readonly type: 'status'; readonly value: MeetingStatus };

/**
 * The app's side of the handshake with the room document (spec L5, M2, M4), and the only
 * module that uses the room's origin. It listens before it sets the frame's `src`, hears only
 * the room's origin from the frame's own window, posts the `join`, or a teacher's `start`, once
 * on the first `ready` and drops its reference to the payload, and owns both deadlines. A `ready` after it
 * means the room reloaded, which counts as `closed`. After the single final status the frame
 * is removed and every later message, a second `closed` from `left.html` included, is ignored.
 */
export function createRoomMeetingClient(options: RoomMeetingClientOptions): MeetingClient {
  const { roomOrigin, host } = options;
  const readyTimeoutMs = options.readyTimeoutMs ?? roomReadyTimeoutMs;
  const connectTimeoutMs = options.connectTimeoutMs ?? roomConnectTimeoutMs;
  const listeners = new Set<(status: MeetingStatus) => void>();
  let frame: HTMLIFrameElement | null = null;
  let pending: MeetingJoinRequest | null = null;
  let joinSent = false;
  let over = false;
  let readyTimer: ReturnType<typeof setTimeout> | undefined;
  let connectTimer: ReturnType<typeof setTimeout> | undefined;
  let ring: FrameRing | null = null;

  trackInputModality(host.ownerDocument);

  const post = (message: unknown): void => {
    frame?.contentWindow?.postMessage(message, roomOrigin);
  };

  const teardown = (): void => {
    over = true;
    pending = null;
    clearTimeout(readyTimer);
    clearTimeout(connectTimer);
    window.removeEventListener('message', onMessage);
    ring?.stop();
    ring = null;
    frame?.remove();
    frame = null;
  };

  const report = (status: MeetingStatus): void => {
    for (const listener of [...listeners]) {
      listener(status);
    }
  };

  const finish = (status: FinalMeetingStatus): void => {
    if (over) {
      return;
    }
    teardown();
    report(status);
  };

  const onReady = (): void => {
    if (joinSent) {
      finish('closed');
      return;
    }

    const request = pending;

    if (request === null) {
      return;
    }
    pending = null;
    clearTimeout(readyTimer);
    post(
      'start' in request
        ? { type: 'start', view: request.view, start: request.start }
        : { type: 'join', view: request.view, join: request.join },
    );
    joinSent = true;
    connectTimer = setTimeout(() => {
      finish('load-failed');
    }, connectTimeoutMs);
  };

  const onRoomStatus = (status: MeetingStatus): void => {
    if (!joinSent) {
      return;
    }
    if (isFinalStatus(status)) {
      finish(status);
      return;
    }
    if (status === 'waiting' || status === 'connected') {
      clearTimeout(connectTimer);
    }
    report(status);
  };

  function onMessage(event: MessageEvent): void {
    if (over || frame === null || event.origin !== roomOrigin || event.source !== frame.contentWindow) {
      return;
    }

    const message = parseRoomMessage(event.data);

    if (message?.type === 'ready') {
      onReady();
    } else if (message?.type === 'status') {
      onRoomStatus(message.value);
    }
  }

  // Best-effort (CR-M3): the frame goes right after the post, and the room's document with
  // it, so Zoom may never run its own leave. Removing the frame is the mechanism: the room's
  // `leaveOnPageUnload` and its `pagehide` cleanup run as its document unloads (online spike
  // items 4 and 11 verify both).
  const leave = (): void => {
    if (over) {
      return;
    }
    if (joinSent) {
      post({ type: 'leave' });
    }
    teardown();
  };

  return {
    join(request, { focus }) {
      if (over || frame !== null) {
        return;
      }
      pending = request;
      frame = createFrame(host.ownerDocument);
      ring = followFrameFocus(host, frame);
      window.addEventListener('message', onMessage);
      // Nothing goes in the URL: the payload travels only in the `join` message.
      frame.src = `${roomOrigin}/`;
      host.append(frame);
      readyTimer = setTimeout(() => {
        finish('load-failed');
      }, readyTimeoutMs);
      if (focus) {
        frame.focus({ preventScroll: true });
        // Not every engine (nor jsdom) shows the page a focus event when focus enters a frame.
        ring.check();
      }
    },
    leave,
    onStatus(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose() {
      leave();
      listeners.clear();
    },
  };
}

/** The room client for a checked origin, or `null` when there is none (state 9, no join sent). */
export function roomMeetingClientFactory(roomOrigin: string | null): MeetingClientFactory | null {
  if (roomOrigin === null) {
    return null;
  }
  // From the start: the key or click that joins comes before any client or frame exists.
  trackInputModality(document);
  return (host) => createRoomMeetingClient({ roomOrigin, host });
}

function createFrame(document: Document): HTMLIFrameElement {
  const frame = document.createElement('iframe');

  frame.title = roomFrameAttributes.title;
  frame.setAttribute('sandbox', roomFrameAttributes.sandbox);
  frame.setAttribute('allow', roomFrameAttributes.allow);
  frame.referrerPolicy = roomFrameAttributes.referrerPolicy;
  frame.className = 'block h-full w-full border-0';
  return frame;
}

function parseRoomMessage(data: unknown): RoomMessage | null {
  if (!isRecord(data)) {
    return null;
  }
  if (data['type'] === 'ready') {
    return { type: 'ready' };
  }

  const value = meetingStatuses.find((status) => status === data['value']);

  return data['type'] === 'status' && value !== undefined ? { type: 'status', value } : null;
}
