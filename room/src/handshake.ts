export type RoomView = 'component' | 'client';

/** The `join` object of `join.default.json` (contracts/live/v1), passed on by the app as is. */
export interface JoinPayload {
  readonly meetingNumber: string;
  readonly passcode: string;
  readonly signature: string;
  readonly userName: string;
  readonly userEmail: string;
  readonly registrantToken: string;
}

export interface JoinRequest {
  readonly view: RoomView;
  readonly join: JoinPayload;
}

/** What the room reports; none of them carries data. */
export type RoomStatus =
  | 'connecting'
  | 'waiting'
  | 'connected'
  | 'reconnecting'
  | 'closed'
  | 'load-failed'
  | 'join-failed'
  | 'expired';

/** The part of a `message` event the room reads. */
export interface RoomMessageEvent {
  readonly origin: string;
  readonly source: unknown;
  readonly data: unknown;
}

/** Where the app's messages arrive: the room's own window. */
export interface MessageTarget {
  addEventListener(type: 'message', listener: (event: RoomMessageEvent) => void): void;
  removeEventListener(type: 'message', listener: (event: RoomMessageEvent) => void): void;
}

/** The app's window, `window.parent`. */
export interface MessagePeer {
  postMessage(message: unknown, targetOrigin: string): void;
}

export interface HandshakeOptions {
  /** The checked app origin: every post names it, and only its messages count. */
  readonly appOrigin: string;
  readonly self: MessageTarget;
  readonly parent: MessagePeer;
  readonly onJoin: (request: JoinRequest) => void;
  readonly onLeave: () => void;
}

export interface RoomHandshake {
  readonly postStatus: (status: RoomStatus) => void;
  readonly dispose: () => void;
}

export function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export interface StatusMessage {
  readonly type: 'status';
  readonly value: RoomStatus;
}

export function statusMessage(value: RoomStatus): StatusMessage {
  return { type: 'status', value };
}

/**
 * The room's side of the handshake (spec L5, M2): it listens before it posts `ready`,
 * accepts messages only from the app's origin and window, hands on the first well-formed
 * `join` and the first `leave`, and ignores everything else.
 */
export function startHandshake(options: HandshakeOptions): RoomHandshake {
  const { appOrigin, parent } = options;
  let joined = false;
  let left = false;

  const listener = (event: RoomMessageEvent): void => {
    if (event.origin !== appOrigin || event.source !== parent) {
      return;
    }
    if (isRecord(event.data) && event.data['type'] === 'leave') {
      if (!left) {
        left = true;
        options.onLeave();
      }
      return;
    }
    if (joined || left) {
      return;
    }

    const request = parseJoinRequest(event.data);

    if (request !== null) {
      joined = true;
      options.onJoin(request);
    }
  };

  options.self.addEventListener('message', listener);
  parent.postMessage({ type: 'ready' }, appOrigin);

  return {
    postStatus: (status) => {
      parent.postMessage(statusMessage(status), appOrigin);
    },
    dispose: () => {
      options.self.removeEventListener('message', listener);
    },
  };
}

const messageKeys: readonly string[] = ['type', 'view', 'join'];

const joinKeys: readonly (keyof JoinPayload)[] = [
  'meetingNumber',
  'passcode',
  'signature',
  'userName',
  'userEmail',
  'registrantToken',
];

/**
 * `{ type: 'join', view, join }` under the contract's «Readings chosen» 6, as the app's
 * validator reads the body: exactly these keys, `join` exactly the six contract keys, each a
 * string that is not blank, and the meeting number 9 or more digits, kept as a string (Zoom
 * ids are int64). An extra key makes the message malformed instead of being dropped, and
 * values are never trimmed.
 */
export function parseJoinRequest(data: unknown): JoinRequest | null {
  if (!isRecord(data) || data['type'] !== 'join' || !hasExactKeys(data, messageKeys)) {
    return null;
  }

  const view = data['view'];
  const join = data['join'];

  if ((view !== 'component' && view !== 'client') || !isRecord(join) || !hasExactKeys(join, joinKeys)) {
    return null;
  }

  const meetingNumber = text(join, 'meetingNumber');
  const passcode = text(join, 'passcode');
  const signature = text(join, 'signature');
  const userName = text(join, 'userName');
  const userEmail = text(join, 'userEmail');
  const registrantToken = text(join, 'registrantToken');

  if (
    meetingNumber === null ||
    !/^\d{9,}$/.test(meetingNumber) ||
    passcode === null ||
    signature === null ||
    userName === null ||
    userEmail === null ||
    registrantToken === null
  ) {
    return null;
  }
  return { view, join: { meetingNumber, passcode, signature, userName, userEmail, registrantToken } };
}

function hasExactKeys(record: Readonly<Record<string, unknown>>, keys: readonly string[]): boolean {
  const present = Object.keys(record);

  return present.length === keys.length && present.every((key) => keys.includes(key));
}

function text(record: Readonly<Record<string, unknown>>, key: string): string | null {
  const value = record[key];
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}
