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
  const meetingNumber = field('meetingNumber');

  if (!meetingNumberPattern.test(meetingNumber)) {
    fail('body.join.meetingNumber', 'digits only, 9 or more');
  }

  return {
    meetingNumber,
    passcode: field('passcode'),
    signature: field('signature'),
    userName: field('userName'),
    userEmail: field('userEmail'),
    registrantToken: field('registrantToken'),
  };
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
