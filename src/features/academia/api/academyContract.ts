import {
  fail,
  readBoolean,
  readInteger,
  readList,
  readNullable,
  readOneOf,
  readOptionalText,
  readRecord,
  readString,
  readText,
} from './contractReaders';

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
  readonly completedLessonCount: number;
  readonly progress: CourseProgress;
}

/** The lesson to go on with, from the Academia OG's first screen. */
export interface ContinueLesson {
  readonly courseId: string;
  readonly courseTitle: string;
  readonly lessonId: string;
  readonly lessonTitle: string;
  readonly lessonNumber: number;
  readonly lessonCount: number;
  readonly positionSeconds: number;
  readonly durationSeconds: number;
}

export interface CoursesResponse {
  readonly courses: readonly Course[];
  readonly continueLesson: ContinueLesson | null;
}

export interface LessonProgress {
  readonly positionSeconds: number;
  readonly completed: boolean;
}

export interface Lesson extends LessonProgress {
  readonly id: string;
  readonly title: string;
  readonly durationSeconds: number;
}

export interface CoursePage extends Course {
  readonly description: string;
  /** Names the cover photo; `null` without one. */
  readonly coverVersion: string | null;
  readonly lessons: readonly Lesson[];
}

export interface Cover {
  readonly version: string;
  readonly jpegBase64: string;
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
  return {
    courses: readList(body['courses'], 'courses', parseCourse),
    continueLesson: readNullable(body['continue'], 'continue', parseContinueLesson),
  };
}

export function parseCourseBody(data: unknown): CoursePage {
  const course = readRecord(readRecord(data, 'body')['course'], 'course');

  return {
    ...parseCourse(course, 'course'),
    description: readOptionalText(course['description'], 'course.description'),
    coverVersion: readNullable(course['coverVersion'], 'course.coverVersion', readString),
    lessons: readList(course['lessons'], 'course.lessons', parseLesson),
  };
}

export function parseCoverBody(data: unknown): Cover {
  const cover = readRecord(readRecord(data, 'body')['cover'], 'cover');
  const jpegBase64 = readString(cover['jpegBase64'], 'cover.jpegBase64');

  // It becomes a `data:` address, so nothing but Base64 may be in it.
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(jpegBase64)) {
    fail('cover.jpegBase64', 'Base64');
  }
  return { version: readString(cover['version'], 'cover.version'), jpegBase64 };
}

/** The video's address: always this API's own, on the app's origin. */
export function parsePlaybackBody(data: unknown): string {
  const playback = readRecord(readRecord(data, 'body')['playback'], 'playback');
  const videoUrl = readString(playback['videoUrl'], 'playback.videoUrl');

  if (!/^\/academy\/lessons\/[\w-]+\/video$/.test(videoUrl)) {
    fail('playback.videoUrl', 'the path of a lesson video');
  }
  return videoUrl;
}

export function parseProgressBody(data: unknown): LessonProgress {
  return parseLessonProgress(readRecord(readRecord(data, 'body')['progress'], 'progress'), 'progress');
}

export function parseLiveClassesResponse(data: unknown): LiveClassesResponse {
  const body = readRecord(data, 'body');
  return { liveClasses: readList(body['liveClasses'], 'liveClasses', parseLiveClass) };
}

function parseCourse(value: unknown, path: string): Course {
  const course = readRecord(value, path);
  const progress = readRecord(course['progress'], `${path}.progress`);

  return {
    id: readString(course['id'], `${path}.id`),
    title: readText(course['title'], `${path}.title`),
    lessonCount: readInteger(course['lessonCount'], `${path}.lessonCount`, 0, Number.MAX_SAFE_INTEGER),
    completedLessonCount: readInteger(
      course['completedLessonCount'],
      `${path}.completedLessonCount`,
      0,
      Number.MAX_SAFE_INTEGER,
    ),
    progress: {
      status: readOneOf(progress['status'], courseProgressStatuses, `${path}.progress.status`),
      percent: readInteger(progress['percent'], `${path}.progress.percent`, 0, 100),
    },
  };
}

function readSeconds(value: unknown, path: string): number {
  return readInteger(value, path, 0, Number.MAX_SAFE_INTEGER);
}

function parseContinueLesson(value: unknown, path: string): ContinueLesson {
  const lesson = readRecord(value, path);

  return {
    courseId: readString(lesson['courseId'], `${path}.courseId`),
    courseTitle: readText(lesson['courseTitle'], `${path}.courseTitle`),
    lessonId: readString(lesson['lessonId'], `${path}.lessonId`),
    lessonTitle: readText(lesson['lessonTitle'], `${path}.lessonTitle`),
    lessonNumber: readInteger(lesson['lessonNumber'], `${path}.lessonNumber`, 1, Number.MAX_SAFE_INTEGER),
    lessonCount: readInteger(lesson['lessonCount'], `${path}.lessonCount`, 1, Number.MAX_SAFE_INTEGER),
    positionSeconds: readSeconds(lesson['positionSeconds'], `${path}.positionSeconds`),
    durationSeconds: readSeconds(lesson['durationSeconds'], `${path}.durationSeconds`),
  };
}

function parseLessonProgress(value: Readonly<Record<string, unknown>>, path: string): LessonProgress {
  return {
    positionSeconds: readSeconds(value['positionSeconds'], `${path}.positionSeconds`),
    completed: readBoolean(value['completed'], `${path}.completed`),
  };
}

function parseLesson(value: unknown, path: string): Lesson {
  const lesson = readRecord(value, path);

  return {
    id: readString(lesson['id'], `${path}.id`),
    title: readText(lesson['title'], `${path}.title`),
    durationSeconds: readSeconds(lesson['durationSeconds'], `${path}.durationSeconds`),
    ...parseLessonProgress(lesson, path),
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
