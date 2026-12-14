import {
  readInteger,
  readList,
  readNullable,
  readOneOf,
  readOptionalText,
  readRecord,
  readString,
  readText,
} from '../../academia/api/contractReaders';

/** The most lessons a course holds; the server refuses one more. */
export const courseLessonsMax = 200;

/** The management of the recorded courses (`contracts/academy/v1/`, the `/admin` routes). */
export type CourseStatus = 'draft' | 'published';

export interface AdminLesson {
  readonly id: string;
  readonly title: string;
  readonly durationSeconds: number;
  /** The file's name in Drive. */
  readonly videoName: string;
  readonly videoUrl: string;
}

export interface AdminCourse {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly status: CourseStatus;
  readonly coverVersion: string | null;
  readonly lessons: readonly AdminLesson[];
}

export interface AdminCourses {
  readonly courses: readonly AdminCourse[];
  /** Whom the files are shared with in Drive; `null` while the videos are not set up here. */
  readonly driveAccount: string | null;
}

export interface CheckedVideo {
  readonly name: string;
  readonly durationSeconds: number;
}

const courseStatuses: readonly CourseStatus[] = ['draft', 'published'];

export const courseTitleMax = 80;
export const courseDescriptionMax = 240;
export const lessonTitleMax = 80;

export function parseAdminCourses(data: unknown): AdminCourses {
  const body = readRecord(data, 'body');

  return {
    courses: readList(body['courses'], 'courses', parseCourse),
    driveAccount: readNullable(body['driveAccount'], 'driveAccount', readText),
  };
}

export function parseAdminCourseBody(data: unknown): AdminCourse {
  return parseCourse(readRecord(data, 'body')['course'], 'course');
}

export function parseVideoCheck(data: unknown): CheckedVideo {
  const video = readRecord(readRecord(data, 'body')['video'], 'video');

  return { name: readText(video['name'], 'video.name'), durationSeconds: readSeconds(video['durationSeconds'], 'video.durationSeconds') };
}

export function parseNoContent(): null {
  return null;
}

function readSeconds(value: unknown, path: string): number {
  return readInteger(value, path, 1, Number.MAX_SAFE_INTEGER);
}

function parseLesson(value: unknown, path: string): AdminLesson {
  const lesson = readRecord(value, path);

  return {
    id: readString(lesson['id'], `${path}.id`),
    title: readText(lesson['title'], `${path}.title`),
    durationSeconds: readSeconds(lesson['durationSeconds'], `${path}.durationSeconds`),
    videoName: readText(lesson['videoName'], `${path}.videoName`),
    videoUrl: readString(lesson['videoUrl'], `${path}.videoUrl`),
  };
}

function parseCourse(value: unknown, path: string): AdminCourse {
  const course = readRecord(value, path);

  return {
    id: readString(course['id'], `${path}.id`),
    title: readText(course['title'], `${path}.title`),
    description: readOptionalText(course['description'], `${path}.description`),
    status: readOneOf(course['status'], courseStatuses, `${path}.status`),
    coverVersion: readNullable(course['coverVersion'], `${path}.coverVersion`, readString),
    lessons: readList(course['lessons'], `${path}.lessons`, parseLesson),
  };
}
