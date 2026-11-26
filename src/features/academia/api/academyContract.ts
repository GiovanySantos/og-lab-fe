import { isRecord } from '../../../lib/json';

/** Academy contract v1; the shape is recorded in docs/specs/academia-entrada.md. */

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

export class ContractError extends Error {
  override readonly name = 'ContractError';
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
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?[+-]\d{2}:\d{2}$/;

export function parseCoursesResponse(data: unknown): CoursesResponse {
  const body = readRecord(data, 'body');
  const courses = readArray(body['courses'], 'courses').map((item, index) =>
    parseCourse(item, `courses[${String(index)}]`),
  );
  return { courses };
}

export function parseLiveClassesResponse(data: unknown): LiveClassesResponse {
  const body = readRecord(data, 'body');
  const liveClasses = readArray(body['liveClasses'], 'liveClasses').map((item, index) =>
    parseLiveClass(item, `liveClasses[${String(index)}]`),
  );
  return { liveClasses };
}

function parseCourse(value: unknown, path: string): Course {
  const course = readRecord(value, path);
  const progress = readRecord(course['progress'], `${path}.progress`);

  return {
    id: readString(course['id'], `${path}.id`),
    title: readString(course['title'], `${path}.title`),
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

  if (!isoDateTimeWithOffset.test(startsAt) || Number.isNaN(Date.parse(startsAt))) {
    fail(`${path}.startsAt`, 'an ISO 8601 date-time with a ±hh:mm offset');
  }

  return {
    id: readString(liveClass['id'], `${path}.id`),
    title: readString(liveClass['title'], `${path}.title`),
    startsAt,
    status: readOneOf(liveClass['status'], liveClassStatuses, `${path}.status`),
  };
}

function fail(path: string, expected: string): never {
  throw new ContractError(`${path}: expected ${expected}`);
}

function readRecord(value: unknown, path: string): Readonly<Record<string, unknown>> {
  if (!isRecord(value)) {
    fail(path, 'an object');
  }
  return value;
}

function readArray(value: unknown, path: string): readonly unknown[] {
  if (!Array.isArray(value)) {
    fail(path, 'an array');
  }
  return value;
}

function readString(value: unknown, path: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    fail(path, 'a non-empty string');
  }
  return value;
}

function readInteger(value: unknown, path: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    fail(path, `an integer from ${String(min)} to ${String(max)}`);
  }
  return value;
}

function readOneOf<T extends string>(value: unknown, options: readonly T[], path: string): T {
  const match = options.find((option) => option === value);

  if (match === undefined) {
    fail(path, `one of ${options.join(', ')}`);
  }
  return match;
}
