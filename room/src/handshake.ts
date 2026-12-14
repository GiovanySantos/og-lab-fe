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

/**
 * The `start` object of `live-class-schedule.start.json` (contracts/academy/v1): the teacher's
 * own entry. `zak` is Zoom's key of the meeting's host and opens any meeting of that user.
 */
export interface StartPayload {
  readonly meetingNumber: string;
  readonly passcode: string;
  readonly signature: string;
  readonly userName: string;
  readonly zak: string;
}

export interface StartRequest {
  readonly view: RoomView;
  readonly start: StartPayload;
}

/** One entry per document: a member's or the teacher's. */
export type RoomRequest = JoinRequest | StartRequest;

/** What the room reports; none of them carries data. */
export type RoomStatus =
  | 'connecting'
  | 'waiting'
  | 'connected'
  | 'reconnecting'
  | 'closed'
  | 'load-failed'
  | 'join-failed'
  | 'expired'
  /** Only for a teacher: Zoom holds another meeting of theirs open. */
  | 'other-meeting-running';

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
  readonly onJoin: (request: RoomRequest) => void;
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
 * `join` or `start`, never both, and the first `leave`, and ignores everything else.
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

    const request = parseJoinRequest(event.data) ?? parseStartRequest(event.data);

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

const startKeys: readonly (keyof StartPayload)[] = ['meetingNumber', 'passcode', 'signature', 'userName', 'zak'];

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
  const message = readMessage(data, 'join', joinKeys);

  if (message === null) {
    return null;
  }

  const { view, payload } = message;
  const entry = readEntry(payload);
  const userEmail = text(payload, 'userEmail');
  const registrantToken = text(payload, 'registrantToken');

  return entry === null || userEmail === null || registrantToken === null
    ? null
    : { view, join: { ...entry, userEmail, registrantToken } };
}

/** `{ type: 'start', view, start }`, as strict as the join: `start` holds exactly its five keys. */
export function parseStartRequest(data: unknown): StartRequest | null {
  const message = readMessage(data, 'start', startKeys);

  if (message === null) {
    return null;
  }

  const entry = readEntry(message.payload);
  const zak = text(message.payload, 'zak');

  return entry === null || zak === null ? null : { view: message.view, start: { ...entry, zak } };
}

interface EntryMessage {
  readonly view: RoomView;
  readonly payload: Readonly<Record<string, unknown>>;
}

/** The message `{ type, view, [type] }`, whose payload holds exactly `keys`. */
function readMessage(data: unknown, type: 'join' | 'start', keys: readonly string[]): EntryMessage | null {
  if (!isRecord(data) || data['type'] !== type || !hasExactKeys(data, ['type', 'view', type])) {
    return null;
  }

  const view = data['view'];
  const payload = data[type];

  return (view === 'component' || view === 'client') && isRecord(payload) && hasExactKeys(payload, keys)
    ? { view, payload }
    : null;
}

/** What both entries hold. */
function readEntry(
  payload: Readonly<Record<string, unknown>>,
): Pick<JoinPayload, 'meetingNumber' | 'passcode' | 'signature' | 'userName'> | null {
  const meetingNumber = text(payload, 'meetingNumber');
  const passcode = text(payload, 'passcode');
  const signature = text(payload, 'signature');
  const userName = text(payload, 'userName');

  return meetingNumber === null ||
    !/^\d{9,}$/.test(meetingNumber) ||
    passcode === null ||
    signature === null ||
    userName === null
    ? null
    : { meetingNumber, passcode, signature, userName };
}

function hasExactKeys(record: Readonly<Record<string, unknown>>, keys: readonly string[]): boolean {
  const present = Object.keys(record);

  return present.length === keys.length && present.every((key) => keys.includes(key));
}

function text(record: Readonly<Record<string, unknown>>, key: string): string | null {
  const value = record[key];
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}
