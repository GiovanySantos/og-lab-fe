import { isRecord } from '../../lib/json';

/**
 * Live contract v1 (`contracts/live/v1/`): the 200 body of `POST /academy/live-classes/{id}/join`.
 * The app passes it to the room unchanged, so it never reaches React state, a cache, a URL,
 * storage or a log.
 */
export interface LiveJoin {
  readonly meetingNumber: string;
  readonly passcode: string;
  readonly signature: string;
  readonly userName: string;
  readonly userEmail: string;
  readonly registrantToken: string;
}

/**
 * Academy contract v1: the 200 body of `POST /academy/live-class-schedule/{id}/start`, which
 * opens the meeting as its host. `zak` is Zoom's key of the teacher's user and opens any meeting
 * of that user, so this too goes to the room unchanged and stays nowhere in the app.
 */
export interface LiveStart {
  readonly meetingNumber: string;
  readonly passcode: string;
  readonly signature: string;
  readonly userName: string;
  readonly zak: string;
}

/** A body outside the contract; its message names the field, never a value. */
export class JoinContractError extends Error {
  override readonly name = 'JoinContractError';
}

const joinKeys: readonly (keyof LiveJoin)[] = [
  'meetingNumber',
  'passcode',
  'signature',
  'userName',
  'userEmail',
  'registrantToken',
];

const startKeys: readonly (keyof LiveStart)[] = ['meetingNumber', 'passcode', 'signature', 'userName', 'zak'];

// Zoom ids are int64 and can pass 10 digits, so the number stays a string (A21).
const meetingNumberPattern = /^\d{9,}$/;

/**
 * The contract's «Readings chosen» 6: exactly the key `join`, holding exactly the six keys,
 * each a string that is not blank, and a meeting number of 9 or more digits. An extra key is
 * rejected, not dropped, since the body goes to the room as is; values are never trimmed.
 */
export function parseJoinResponse(data: unknown): LiveJoin {
  const body = readExactRecord(data, 'body', ['join']);
  const join = readExactRecord(body['join'], 'body.join', joinKeys);
  const field = (key: keyof LiveJoin): string => readText(join[key], `body.join.${key}`);

  return {
    meetingNumber: readMeetingNumber(join['meetingNumber'], 'body.join.meetingNumber'),
    passcode: field('passcode'),
    signature: field('signature'),
    userName: field('userName'),
    userEmail: field('userEmail'),
    registrantToken: field('registrantToken'),
  };
}

/** The academy contract's «Readings chosen» 9, as strict as the join's. */
export function parseStartResponse(data: unknown): LiveStart {
  const body = readExactRecord(data, 'body', ['start']);
  const start = readExactRecord(body['start'], 'body.start', startKeys);
  const field = (key: keyof LiveStart): string => readText(start[key], `body.start.${key}`);

  return {
    meetingNumber: readMeetingNumber(start['meetingNumber'], 'body.start.meetingNumber'),
    passcode: field('passcode'),
    signature: field('signature'),
    userName: field('userName'),
    zak: field('zak'),
  };
}

function readMeetingNumber(value: unknown, path: string): string {
  const meetingNumber = readText(value, path);

  if (!meetingNumberPattern.test(meetingNumber)) {
    fail(path, 'digits only, 9 or more');
  }
  return meetingNumber;
}

function fail(path: string, expected: string): never {
  throw new JoinContractError(`${path}: expected ${expected}`);
}

function readExactRecord(
  value: unknown,
  path: string,
  keys: readonly string[],
): Readonly<Record<string, unknown>> {
  if (!isRecord(value)) {
    fail(path, 'an object');
  }

  const present = Object.keys(value);

  if (present.length !== keys.length || !present.every((key) => keys.includes(key))) {
    fail(path, `exactly the keys ${keys.join(', ')}`);
  }
  return value;
}

function readText(value: unknown, path: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    fail(path, 'a non-blank string');
  }
  return value;
}
