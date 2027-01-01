import {
  fail,
  readBoolean,
  readInteger,
  readNickname,
  readNullable,
  readOneOf,
  readRecord,
  readString,
  readText,
  readUniqueList,
} from './contractReaders';

/** `GET /academy/tracks` (academy v1, «The tracks summary»): the entrance's recorded side. */

export type CourseStatus = 'notStarted' | 'inProgress' | 'completed';

export interface SummaryCourse {
  readonly id: string;
  readonly title: string;
  readonly lessons: number;
  readonly completedLessons: number;
}

export interface SummaryTrack {
  readonly id: string;
  readonly title: string;
  /** `null` for a track open to every level («Livre»). */
  readonly levelName: string | null;
  readonly locked: boolean;
  /** The XP still needed while `locked`, else `null`. */
  readonly xpMissing: number | null;
  readonly courses: readonly SummaryCourse[];
}

export interface ContinueLesson {
  readonly courseId: string;
  readonly courseTitle: string;
  readonly lessonId: string;
  readonly lessonNumber: string;
  readonly lessonTitle: string;
  readonly moduleTitle: string;
  readonly teacher: { readonly nickname: string } | null;
  readonly positionSeconds: number;
  readonly durationSeconds: number;
}

export interface TracksSummary {
  readonly level: { readonly id: string; readonly name: string; readonly xp: number };
  readonly continueLesson: ContinueLesson | null;
  readonly tracks: readonly SummaryTrack[];
}

const courseStatuses: readonly CourseStatus[] = ['notStarted', 'inProgress', 'completed'];
const maxSeconds = 24 * 60 * 60;
const maxCount = 10_000;

export function parseTracksSummary(data: unknown): TracksSummary {
  const body = readRecord(data, 'body');
  const level = readRecord(body['level'], 'level');

  return {
    level: {
      id: readString(level['id'], 'level.id'),
      name: readText(level['name'], 'level.name'),
      xp: readInteger(level['xp'], 'level.xp', 0, 2_000_000_000),
    },
    continueLesson: readNullable(body['continue'], 'continue', parseContinue),
    tracks: readUniqueList(body['tracks'], 'tracks', parseTrack),
  };
}

function parseContinue(value: unknown, path: string): ContinueLesson {
  const lesson = readRecord(value, path);
  const durationSeconds = readInteger(lesson['durationSeconds'], `${path}.durationSeconds`, 1, maxSeconds);

  return {
    courseId: readString(lesson['courseId'], `${path}.courseId`),
    courseTitle: readText(lesson['courseTitle'], `${path}.courseTitle`),
    lessonId: readString(lesson['lessonId'], `${path}.lessonId`),
    lessonNumber: readText(lesson['lessonNumber'], `${path}.lessonNumber`),
    lessonTitle: readText(lesson['lessonTitle'], `${path}.lessonTitle`),
    moduleTitle: readText(lesson['moduleTitle'], `${path}.moduleTitle`),
    teacher: readNullable(lesson['teacher'], `${path}.teacher`, readNickname),
    positionSeconds: readInteger(lesson['positionSeconds'], `${path}.positionSeconds`, 0, durationSeconds),
    durationSeconds,
  };
}

function parseTrack(value: unknown, path: string): SummaryTrack {
  const track = readRecord(value, path);
  const levelId = readNullable(track['levelId'], `${path}.levelId`, readString);
  const levelName = readNullable(track['levelName'], `${path}.levelName`, readText);
  const locked = readBoolean(track['locked'], `${path}.locked`);
  const xpMissing = readNullable(track['xpMissing'], `${path}.xpMissing`, (item, itemPath) =>
    readInteger(item, itemPath, 1, 2_000_000_000),
  );

  if ((levelId === null) !== (levelName === null)) {
    fail(`${path}.levelName`, 'null exactly when levelId is null');
  }
  if (locked !== (xpMissing !== null)) {
    fail(`${path}.xpMissing`, 'a number exactly when the track is locked');
  }

  return {
    id: readString(track['id'], `${path}.id`),
    title: readText(track['title'], `${path}.title`),
    levelName,
    locked,
    xpMissing,
    courses: readUniqueList(track['courses'], `${path}.courses`, parseCourse),
  };
}

function parseCourse(value: unknown, path: string): SummaryCourse {
  const course = readRecord(value, path);
  const lessons = readInteger(course['lessons'], `${path}.lessons`, 0, maxCount);

  readNullable(course['coverUrl'], `${path}.coverUrl`, readString);
  readInteger(course['durationSeconds'], `${path}.durationSeconds`, 0, maxCount * maxSeconds);
  readOneOf(course['status'], courseStatuses, `${path}.status`);
  return {
    id: readString(course['id'], `${path}.id`),
    title: readText(course['title'], `${path}.title`),
    lessons,
    completedLessons: readInteger(course['completedLessons'], `${path}.completedLessons`, 0, lessons),
  };
}

/** The lessons of a track, done and in all, summed over its courses. */
export function trackLessons(track: SummaryTrack): { readonly done: number; readonly total: number } {
  return track.courses.reduce(
    (sum, course) => ({ done: sum.done + course.completedLessons, total: sum.total + course.lessons }),
    { done: 0, total: 0 },
  );
}

/**
 * The track the «Cursos» header counts: the one that holds the lesson to continue, else the
 * first unlocked track with lessons, else none.
 */
export function currentTrack(summary: TracksSummary): SummaryTrack | null {
  const resumeCourse = summary.continueLesson?.courseId;
  const holder = summary.tracks.find((track) => track.courses.some((course) => course.id === resumeCourse));

  return holder ?? summary.tracks.find((track) => !track.locked && trackLessons(track).total > 0) ?? null;
}
