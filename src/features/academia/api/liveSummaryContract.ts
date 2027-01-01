import {
  fail,
  readArray,
  readBoolean,
  readInteger,
  readNickname,
  readNullable,
  readRecord,
  readString,
  readText,
  readUniqueList,
  readUtcDateTime,
} from './contractReaders';

/** `GET /academy/live` (academy live v1): the entrance's live side. */

export interface LiveNow {
  readonly id: string;
  readonly title: string;
  readonly teacher: { readonly nickname: string };
  readonly startedAt: string;
  readonly endsAt: string;
  readonly people: number;
  readonly capacity: number;
  readonly sample: readonly { readonly nickname: string }[];
}

export interface UpcomingClass {
  readonly id: string;
  readonly title: string;
  readonly teacher: { readonly nickname: string };
  readonly startsAt: string;
  readonly durationMinutes: number;
  readonly capacity: number;
  readonly reminded: boolean;
}

export interface LiveSummary {
  readonly now: LiveNow | null;
  readonly upcoming: readonly UpcomingClass[];
  readonly notifyNext: boolean;
  readonly canSchedule: boolean;
}

/** 1a: a room open now; 1b: none open, the next scheduled; 1c: nothing scheduled. */
export type LiveState = 'now' | 'next' | 'empty';

const classId = /^lc-[0-9a-f]{12}$/;
const maxCapacity = 50;

export function parseLiveSummary(data: unknown): LiveSummary {
  const body = readRecord(data, 'body');

  return {
    now: readNullable(body['now'], 'now', parseNow),
    upcoming: readUniqueList(body['upcoming'], 'upcoming', parseUpcoming, 10),
    notifyNext: readBoolean(body['notifyNext'], 'notifyNext'),
    canSchedule: readBoolean(body['canSchedule'], 'canSchedule'),
  };
}

export function liveState(summary: LiveSummary): LiveState {
  if (summary.now !== null) {
    return 'now';
  }
  return summary.upcoming.length > 0 ? 'next' : 'empty';
}

function readClassId(value: unknown, path: string): string {
  const id = readString(value, path);

  if (!classId.test(id)) {
    fail(path, '"lc-" and 12 lower-case hexadecimal characters');
  }
  return id;
}

function readCourseId(value: unknown, path: string): void {
  readNullable(value, path, readString);
}

function parseNow(value: unknown, path: string): LiveNow {
  const now = readRecord(value, path);
  const startedAt = readUtcDateTime(now['startedAt'], `${path}.startedAt`);
  const endsAt = readUtcDateTime(now['endsAt'], `${path}.endsAt`);
  const capacity = readInteger(now['capacity'], `${path}.capacity`, 2, maxCapacity);

  if (Date.parse(endsAt) <= Date.parse(startedAt)) {
    fail(`${path}.endsAt`, 'an instant after startedAt');
  }
  readCourseId(now['courseId'], `${path}.courseId`);
  return {
    id: readClassId(now['id'], `${path}.id`),
    title: readText(now['title'], `${path}.title`),
    teacher: readNickname(now['teacher'], `${path}.teacher`),
    startedAt,
    endsAt,
    people: readInteger(now['people'], `${path}.people`, 0, capacity),
    capacity,
    sample: readArray(now['sample'], `${path}.sample`, 4).map((item, index) =>
      readNickname(item, `${path}.sample[${String(index)}]`),
    ),
  };
}

function parseUpcoming(value: unknown, path: string): UpcomingClass {
  const upcoming = readRecord(value, path);

  readCourseId(upcoming['courseId'], `${path}.courseId`);
  return {
    id: readClassId(upcoming['id'], `${path}.id`),
    title: readText(upcoming['title'], `${path}.title`),
    teacher: readNickname(upcoming['teacher'], `${path}.teacher`),
    startsAt: readUtcDateTime(upcoming['startsAt'], `${path}.startsAt`),
    durationMinutes: readInteger(upcoming['durationMinutes'], `${path}.durationMinutes`, 15, 6 * 60),
    capacity: readInteger(upcoming['capacity'], `${path}.capacity`, 2, maxCapacity),
    reminded: readBoolean(upcoming['reminded'], `${path}.reminded`),
  };
}
