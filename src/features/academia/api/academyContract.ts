import { fail, readInteger, readUniqueList, readOneOf, readRecord, readString, readText } from './contractReaders';

export { ContractError } from './contractReaders';

/** Academy contract v1: fixtures in contracts/academy/v1, conventions in docs/decisions.md. */

export type CourseProgressStatus = 'notStarted' | 'inProgress' | 'completed';

export interface CourseProgress {
  readonly status: CourseProgressStatus;
  readonly percent: number;
}

export interface Course {
  readonly id: string;
  readonly title: string;
  readonly lessonCount: number;
  readonly progress: CourseProgress;
}

export interface CoursesResponse {
  readonly courses: readonly Course[];
}

export type LiveClassStatus = 'live' | 'scheduled';

export interface LiveClass {
  readonly id: string;
  readonly title: string;
  readonly startsAt: string;
  readonly status: LiveClassStatus;
}

export interface LiveClassesResponse {
  readonly liveClasses: readonly LiveClass[];
}

const courseProgressStatuses: readonly CourseProgressStatus[] = [
  'notStarted',
  'inProgress',
  'completed',
];
const liveClassStatuses: readonly LiveClassStatus[] = ['live', 'scheduled'];
// The server sends each class's local time with its ±hh:mm offset; UTC "Z" is
// rejected (owner, 2026-11-26), so the screen never shows a UTC time as local.
const isoDateTimeWithOffset =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?[+-]\d{2}:\d{2}$/;

export function parseCoursesResponse(data: unknown): CoursesResponse {
  const body = readRecord(data, 'body');
  return { courses: readUniqueList(body['courses'], 'courses', parseCourse) };
}

export function parseLiveClassesResponse(data: unknown): LiveClassesResponse {
  const body = readRecord(data, 'body');
  return { liveClasses: readUniqueList(body['liveClasses'], 'liveClasses', parseLiveClass) };
}

function parseCourse(value: unknown, path: string): Course {
  const course = readRecord(value, path);
  const progress = readRecord(course['progress'], `${path}.progress`);

  return {
    id: readString(course['id'], `${path}.id`),
    title: readText(course['title'], `${path}.title`),
    lessonCount: readInteger(course['lessonCount'], `${path}.lessonCount`, 0, Number.MAX_SAFE_INTEGER),
    progress: {
      status: readOneOf(progress['status'], courseProgressStatuses, `${path}.progress.status`),
      percent: readInteger(progress['percent'], `${path}.progress.percent`, 0, 100),
    },
  };
}

function parseLiveClass(value: unknown, path: string): LiveClass {
  const liveClass = readRecord(value, path);
  const startsAt = readString(liveClass['startsAt'], `${path}.startsAt`);

  if (!isExistingDateTime(startsAt)) {
    fail(`${path}.startsAt`, 'an existing ISO 8601 date-time with a ±hh:mm offset');
  }

  return {
    id: readString(liveClass['id'], `${path}.id`),
    title: readText(liveClass['title'], `${path}.title`),
    startsAt,
    status: readOneOf(liveClass['status'], liveClassStatuses, `${path}.status`),
  };
}

/** Rejects well-formed but impossible values such as 30 Feb or 24:00. */
function isExistingDateTime(value: string): boolean {
  const match = isoDateTimeWithOffset.exec(value);

  if (match === null || Number.isNaN(Date.parse(value))) {
    return false;
  }

  const [, year, month, day, hour, minute, second = '00'] = match;
  // Date.UTC rolls an impossible field over (30 Feb becomes 2 Mar), so the
  // round trip no longer matches the wall-clock date and time that were sent.
  const wallClock = new Date(
    Date.UTC(
      Number(year),
      Number(month) - 1,
      Number(day),
      Number(hour),
      Number(minute),
      Number(second),
    ),
  );

  return (
    !Number.isNaN(wallClock.getTime()) &&
    wallClock.toISOString().slice(0, 16) === value.slice(0, 16)
  );
}
