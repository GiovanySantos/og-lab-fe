import {
  fail,
  readArray,
  readBoolean,
  readCount,
  readExact,
  readInstant,
  readInteger,
  readList,
  readNullable,
  readOneOf,
  readOptionalText,
  readString,
  readText,
  readUuid,
} from './academyReaders';

/**
 * The recorded courses of academy contract v1 (`contracts/academy/v1/`, README «The model»):
 * tracks, courses, lessons, progress, the teachers' video requests and uploads, and their
 * management under `/admin/academy`.
 */

export const courseStatuses = ['notStarted', 'inProgress', 'completed'] as const;
export type CourseStatus = (typeof courseStatuses)[number];

export const progressions = ['modulesInOrder', 'free'] as const;
export type Progression = (typeof progressions)[number];

export const lockedReasons = ['previousModule', 'level'] as const;
export type LockedReason = (typeof lockedReasons)[number];

export const publishStatuses = ['draft', 'published'] as const;
export type PublishStatus = (typeof publishStatuses)[number];

export const videoRequestStatuses = ['pending', 'approved', 'refused', 'expired', 'uploaded', 'cancelled'] as const;
export type VideoRequestStatus = (typeof videoRequestStatuses)[number];

export const videoStates = ['uploading', 'checking', 'ready', 'failed'] as const;
export type VideoState = (typeof videoStates)[number];

/** `video-invalid.json`'s `reason` (README, reading 14). */
export const videoInvalidReasons = [
  'unreadable',
  'notFaststart',
  'videoCodec',
  'videoSize',
  'audioCodec',
  'extraTracks',
  'metadata',
  'durationMismatch',
  'sizeMismatch',
] as const;
export type VideoInvalidReason = (typeof videoInvalidReasons)[number];

export interface Nickname {
  readonly nickname: string;
}

export interface Person {
  readonly id: string;
  readonly nickname: string;
}

export interface TitledRef {
  readonly id: string;
  readonly title: string;
}

export interface CourseCard {
  readonly id: string;
  readonly title: string;
  readonly coverUrl: string | null;
  readonly lessons: number;
  readonly completedLessons: number;
  readonly durationSeconds: number;
  readonly status: CourseStatus;
}

export interface MemberTrack {
  readonly id: string;
  readonly title: string;
  readonly levelId: string | null;
  readonly levelName: string | null;
  readonly locked: boolean;
  readonly xpMissing: number | null;
  readonly courses: readonly CourseCard[];
}

export interface ContinueLesson {
  readonly courseId: string;
  readonly courseTitle: string;
  readonly lessonId: string;
  readonly lessonNumber: string;
  readonly lessonTitle: string;
  readonly moduleTitle: string;
  readonly teacher: Nickname | null;
  readonly positionSeconds: number;
  readonly durationSeconds: number;
}

/** The reader's access level and XP. */
export interface ReaderLevel {
  readonly id: string;
  readonly name: string;
  readonly xp: number;
}

export interface TracksResponse {
  readonly level: ReaderLevel;
  readonly continue: ContinueLesson | null;
  readonly tracks: readonly MemberTrack[];
}

export interface CourseProgressCount {
  readonly completedLessons: number;
  readonly lessons: number;
  readonly percent: number;
}

export interface LessonRow {
  readonly id: string;
  readonly number: string;
  readonly title: string;
  readonly durationSeconds: number;
  readonly positionSeconds: number;
  readonly completed: boolean;
  readonly locked: boolean;
}

export interface MemberModule {
  readonly id: string;
  readonly title: string;
  readonly locked: boolean;
  readonly lockedReason: LockedReason | null;
  readonly completed: boolean;
  readonly lessons: readonly LessonRow[];
}

export interface CourseDetail {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly teacher: Nickname | null;
  readonly track: { readonly id: string; readonly title: string; readonly levelName: string | null } | null;
  readonly positionInTrack: { readonly position: number; readonly courses: number } | null;
  readonly audience: { readonly levelName: string | null; readonly planName: string | null } | null;
  readonly progression: Progression;
  readonly coverUrl: string | null;
  readonly supportText: TitledRef | null;
  readonly progress: CourseProgressCount;
  readonly durationSeconds: number;
  readonly nextLessonId: string | null;
  readonly modules: readonly MemberModule[];
}

export interface LessonDetail {
  readonly id: string;
  readonly number: string;
  readonly title: string;
  readonly summary: string;
  readonly teacher: Nickname | null;
  readonly module: { readonly id: string; readonly number: number; readonly title: string };
  readonly course: { readonly id: string; readonly title: string; readonly progress: CourseProgressCount };
  readonly durationSeconds: number;
  readonly positionSeconds: number;
  readonly completed: boolean;
  readonly supportText: TitledRef | null;
  readonly siblings: readonly LessonRow[];
  readonly nextModule: {
    readonly id: string;
    readonly number: number;
    readonly title: string;
    readonly locked: boolean;
    readonly lessons: readonly LessonRow[];
  } | null;
  readonly next: { readonly id: string; readonly number: string; readonly title: string; readonly locked: boolean } | null;
  readonly videoUrl: string;
}

export interface LessonProgress {
  readonly positionSeconds: number;
  readonly furthestSeconds: number;
  readonly completed: boolean;
  readonly xpGained: number;
  readonly courseCompleted: boolean;
}

export interface VideoRequest {
  readonly id: string;
  readonly teacher: Person;
  readonly courseId: string;
  readonly courseTitle: string;
  readonly moduleId: string;
  readonly moduleTitle: string;
  readonly lessonNumber: string;
  readonly title: string;
  readonly summary: string;
  readonly durationSeconds: number;
  readonly sizeBytes: number;
  readonly status: VideoRequestStatus;
  readonly reason: string | null;
  readonly expiresAt: string | null;
  readonly lessonId: string | null;
  readonly videoId: string | null;
  readonly videoState: VideoState | null;
  readonly createdAt: string;
  readonly decidedAt: string | null;
}

export interface VideoLimits {
  readonly maxDurationSeconds: number;
  readonly maxSizeBytes: number;
  readonly maxVideosPerModule: number;
}

export interface VideoSpace {
  readonly usedBytes: number;
  readonly ceilingBytes: number;
  readonly paused: boolean;
}

export interface AdminVideoSpace extends VideoSpace {
  readonly storedSeconds: number;
}

export interface TeachingCourse {
  readonly id: string;
  readonly title: string;
  readonly modules: readonly { readonly id: string; readonly title: string; readonly lessons: number; readonly limit: number }[];
}

export interface TeachingResponse {
  readonly courses: readonly TeachingCourse[];
  readonly requests: readonly VideoRequest[];
  readonly limits: VideoLimits;
  readonly space: VideoSpace;
  readonly termAccepted: boolean;
}

export interface UploadReservation {
  readonly videoId: string;
  readonly partSize: number;
  readonly partCount: number;
}

export interface AdminCourseSummary {
  readonly id: string;
  readonly title: string;
  readonly status: PublishStatus;
  readonly teacher: Nickname | null;
  readonly lessons: number;
  readonly lessonsWithVideo: number;
}

export interface AdminTrack {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly levelId: string | null;
  readonly levelName: string | null;
  readonly status: PublishStatus;
  readonly version: number;
  readonly publishedAt: string | null;
  readonly courses: readonly AdminCourseSummary[];
}

export interface AdminAcademyResponse {
  readonly space: AdminVideoSpace;
  readonly limits: VideoLimits;
  readonly requests: readonly VideoRequest[];
  readonly tracks: readonly AdminTrack[];
  readonly looseCourses: readonly AdminCourseSummary[];
  readonly teachers: readonly Person[];
  readonly supportTexts: readonly TitledRef[];
}

/** Library v1's audience rule. */
export interface CourseAudience {
  readonly levelAndPlan: { readonly minLevelId: string; readonly minPlanId: string } | null;
  readonly roleIds: readonly string[];
}

export interface AdminLesson {
  readonly id: string;
  readonly number: string;
  readonly title: string;
  readonly summary: string;
  readonly durationSeconds: number | null;
  readonly teacher: Person | null;
  readonly supportText: TitledRef | null;
  readonly videoState: VideoState | null;
  readonly visible: boolean;
  readonly version: number;
}

export interface AdminModule {
  readonly id: string;
  readonly title: string;
  readonly version: number;
  readonly lessons: readonly AdminLesson[];
}

export interface AdminCourse {
  readonly id: string;
  readonly trackId: string | null;
  readonly position: number | null;
  readonly title: string;
  readonly description: string;
  readonly teacher: Person | null;
  readonly progression: Progression;
  readonly supportText: TitledRef | null;
  readonly audience: CourseAudience | null;
  readonly coverUrl: string | null;
  readonly status: PublishStatus;
  readonly version: number;
  readonly publishedAt: string | null;
  readonly updatedAt: string;
  readonly modules: readonly AdminModule[];
}

export interface VideoInvalid {
  readonly error: string;
  readonly reason: VideoInvalidReason;
}

const lessonNumberPattern = /^\d+\.\d+$/;
const levelIdPattern = /^[a-z0-9-]+$/;
const coverUrlPattern = /^\/media\/images\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const videoUrlPattern = /^\/academy\/videos\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const maxSeconds = 86_400;

function readPattern(value: unknown, path: string, pattern: RegExp, what: string): string {
  if (typeof value !== 'string' || !pattern.test(value)) {
    fail(path, what);
  }
  return value;
}

const readLessonNumber = (value: unknown, path: string) => readPattern(value, path, lessonNumberPattern, 'a lesson number such as 3.1');
const readLevelId = (value: unknown, path: string) => readPattern(value, path, levelIdPattern, 'an access level id');
const readCoverUrl = (value: unknown, path: string) => readPattern(value, path, coverUrlPattern, 'a /media/images/{id} address');
const readSeconds = (value: unknown, path: string) => readInteger(value, path, 0, maxSeconds);
const readPosition = (value: unknown, path: string) => readInteger(value, path, 1, Number.MAX_SAFE_INTEGER);
const readVersion = readPosition;

function readNickname(value: unknown, path: string): Nickname {
  const record = readExact(value, path, ['nickname']);
  return { nickname: readText(record['nickname'], `${path}.nickname`) };
}

function readPerson(value: unknown, path: string): Person {
  const record = readExact(value, path, ['id', 'nickname']);
  return { id: readUuid(record['id'], `${path}.id`), nickname: readText(record['nickname'], `${path}.nickname`) };
}

function readTitledRef(value: unknown, path: string): TitledRef {
  const record = readExact(value, path, ['id', 'title']);
  return { id: readUuid(record['id'], `${path}.id`), title: readText(record['title'], `${path}.title`) };
}

/** The member's course progress, with `percent` 100 only when every lesson is completed. */
function readProgressCount(value: unknown, path: string): CourseProgressCount {
  const record = readExact(value, path, ['completedLessons', 'lessons', 'percent']);
  const lessons = readCount(record['lessons'], `${path}.lessons`);
  const completedLessons = readInteger(record['completedLessons'], `${path}.completedLessons`, 0, lessons);
  const percent = readInteger(record['percent'], `${path}.percent`, 0, 100);

  if ((percent === 100) !== (lessons > 0 && completedLessons === lessons)) {
    fail(`${path}.percent`, '100 exactly when every lesson is completed');
  }
  return { completedLessons, lessons, percent };
}

function readCourseCard(value: unknown, path: string): CourseCard {
  const record = readExact(value, path, ['id', 'title', 'coverUrl', 'lessons', 'completedLessons', 'durationSeconds', 'status']);
  const lessons = readCount(record['lessons'], `${path}.lessons`);

  return {
    id: readUuid(record['id'], `${path}.id`),
    title: readText(record['title'], `${path}.title`),
    coverUrl: readNullable(record['coverUrl'], `${path}.coverUrl`, readCoverUrl),
    lessons,
    completedLessons: readInteger(record['completedLessons'], `${path}.completedLessons`, 0, lessons),
    durationSeconds: readCount(record['durationSeconds'], `${path}.durationSeconds`),
    status: readOneOf(record['status'], courseStatuses, `${path}.status`),
  };
}

function readMemberTrack(value: unknown, path: string): MemberTrack {
  const record = readExact(value, path, ['id', 'title', 'levelId', 'levelName', 'locked', 'xpMissing', 'courses']);
  const locked = readBoolean(record['locked'], `${path}.locked`);
  const xpMissing = readNullable(record['xpMissing'], `${path}.xpMissing`, (xp, xpPath) =>
    readInteger(xp, xpPath, 1, Number.MAX_SAFE_INTEGER),
  );

  if (locked !== (xpMissing !== null)) {
    fail(`${path}.xpMissing`, 'a number exactly when the track is locked');
  }
  return {
    id: readUuid(record['id'], `${path}.id`),
    title: readText(record['title'], `${path}.title`),
    levelId: readNullable(record['levelId'], `${path}.levelId`, readLevelId),
    levelName: readNullable(record['levelName'], `${path}.levelName`, readText),
    locked,
    xpMissing,
    courses: readList(record['courses'], `${path}.courses`, readCourseCard),
  };
}

function readContinue(value: unknown, path: string): ContinueLesson {
  const record = readExact(value, path, [
    'courseId',
    'courseTitle',
    'lessonId',
    'lessonNumber',
    'lessonTitle',
    'moduleTitle',
    'teacher',
    'positionSeconds',
    'durationSeconds',
  ]);

  return {
    courseId: readUuid(record['courseId'], `${path}.courseId`),
    courseTitle: readText(record['courseTitle'], `${path}.courseTitle`),
    lessonId: readUuid(record['lessonId'], `${path}.lessonId`),
    lessonNumber: readLessonNumber(record['lessonNumber'], `${path}.lessonNumber`),
    lessonTitle: readText(record['lessonTitle'], `${path}.lessonTitle`),
    moduleTitle: readText(record['moduleTitle'], `${path}.moduleTitle`),
    teacher: readNullable(record['teacher'], `${path}.teacher`, readNickname),
    positionSeconds: readSeconds(record['positionSeconds'], `${path}.positionSeconds`),
    durationSeconds: readSeconds(record['durationSeconds'], `${path}.durationSeconds`),
  };
}

function readLevel(value: unknown, path: string): ReaderLevel {
  const record = readExact(value, path, ['id', 'name', 'xp']);
  return {
    id: readLevelId(record['id'], `${path}.id`),
    name: readText(record['name'], `${path}.name`),
    xp: readCount(record['xp'], `${path}.xp`),
  };
}

/** `GET /academy/tracks`: `tracks.default.json`, `tracks.empty.json` (`academia/contrato.md`, section 4.2). */
export function parseTracksResponse(data: unknown): TracksResponse {
  const body = readExact(data, 'body', ['level', 'continue', 'tracks']);
  return {
    level: readLevel(body['level'], 'body.level'),
    continue: readNullable(body['continue'], 'body.continue', readContinue),
    tracks: readList(body['tracks'], 'body.tracks', readMemberTrack),
  };
}

function readLessonRow(value: unknown, path: string): LessonRow {
  const record = readExact(value, path, ['id', 'number', 'title', 'durationSeconds', 'positionSeconds', 'completed', 'locked']);
  return {
    id: readUuid(record['id'], `${path}.id`),
    number: readLessonNumber(record['number'], `${path}.number`),
    title: readText(record['title'], `${path}.title`),
    durationSeconds: readSeconds(record['durationSeconds'], `${path}.durationSeconds`),
    positionSeconds: readSeconds(record['positionSeconds'], `${path}.positionSeconds`),
    completed: readBoolean(record['completed'], `${path}.completed`),
    locked: readBoolean(record['locked'], `${path}.locked`),
  };
}

function readMemberModule(value: unknown, path: string): MemberModule {
  const record = readExact(value, path, ['id', 'title', 'locked', 'lockedReason', 'completed', 'lessons']);
  const locked = readBoolean(record['locked'], `${path}.locked`);
  const lockedReason = readNullable(record['lockedReason'], `${path}.lockedReason`, (reason, reasonPath) =>
    readOneOf(reason, lockedReasons, reasonPath),
  );

  if (locked !== (lockedReason !== null)) {
    fail(`${path}.lockedReason`, 'a reason exactly when the module is locked');
  }
  return {
    id: readUuid(record['id'], `${path}.id`),
    title: readText(record['title'], `${path}.title`),
    locked,
    lockedReason,
    completed: readBoolean(record['completed'], `${path}.completed`),
    lessons: readList(record['lessons'], `${path}.lessons`, readLessonRow),
  };
}

function readCourseTrack(value: unknown, path: string): NonNullable<CourseDetail['track']> {
  const record = readExact(value, path, ['id', 'title', 'levelName']);
  return {
    id: readUuid(record['id'], `${path}.id`),
    title: readText(record['title'], `${path}.title`),
    levelName: readNullable(record['levelName'], `${path}.levelName`, readText),
  };
}

function readPositionInTrack(value: unknown, path: string): NonNullable<CourseDetail['positionInTrack']> {
  const record = readExact(value, path, ['position', 'courses']);
  const courses = readPosition(record['courses'], `${path}.courses`);
  return { position: readInteger(record['position'], `${path}.position`, 1, courses), courses };
}

function readMemberAudience(value: unknown, path: string): NonNullable<CourseDetail['audience']> {
  const record = readExact(value, path, ['levelName', 'planName']);
  return {
    levelName: readNullable(record['levelName'], `${path}.levelName`, readText),
    planName: readNullable(record['planName'], `${path}.planName`, readText),
  };
}

/** `GET /academy/courses/{id}`: `course.default.json`, `course.free.json`. */
export function parseCourseDetailResponse(data: unknown): CourseDetail {
  const body = readExact(data, 'body', ['course']);
  const path = 'body.course';
  const course = readExact(body['course'], path, [
    'id',
    'title',
    'description',
    'teacher',
    'track',
    'positionInTrack',
    'audience',
    'progression',
    'coverUrl',
    'supportText',
    'progress',
    'durationSeconds',
    'nextLessonId',
    'modules',
  ]);

  return {
    id: readUuid(course['id'], `${path}.id`),
    title: readText(course['title'], `${path}.title`),
    description: readOptionalText(course['description'], `${path}.description`),
    teacher: readNullable(course['teacher'], `${path}.teacher`, readNickname),
    track: readNullable(course['track'], `${path}.track`, readCourseTrack),
    positionInTrack: readNullable(course['positionInTrack'], `${path}.positionInTrack`, readPositionInTrack),
    audience: readNullable(course['audience'], `${path}.audience`, readMemberAudience),
    progression: readOneOf(course['progression'], progressions, `${path}.progression`),
    coverUrl: readNullable(course['coverUrl'], `${path}.coverUrl`, readCoverUrl),
    supportText: readNullable(course['supportText'], `${path}.supportText`, readTitledRef),
    progress: readProgressCount(course['progress'], `${path}.progress`),
    durationSeconds: readCount(course['durationSeconds'], `${path}.durationSeconds`),
    nextLessonId: readNullable(course['nextLessonId'], `${path}.nextLessonId`, readUuid),
    modules: readList(course['modules'], `${path}.modules`, readMemberModule),
  };
}

function readLessonModule(value: unknown, path: string): LessonDetail['module'] {
  const record = readExact(value, path, ['id', 'number', 'title']);
  return {
    id: readUuid(record['id'], `${path}.id`),
    number: readPosition(record['number'], `${path}.number`),
    title: readText(record['title'], `${path}.title`),
  };
}

function readLessonCourse(value: unknown, path: string): LessonDetail['course'] {
  const record = readExact(value, path, ['id', 'title', 'progress']);
  return {
    id: readUuid(record['id'], `${path}.id`),
    title: readText(record['title'], `${path}.title`),
    progress: readProgressCount(record['progress'], `${path}.progress`),
  };
}

function readNextModule(value: unknown, path: string): NonNullable<LessonDetail['nextModule']> {
  const record = readExact(value, path, ['id', 'number', 'title', 'locked', 'lessons']);
  return {
    ...readLessonModule({ id: record['id'], number: record['number'], title: record['title'] }, path),
    locked: readBoolean(record['locked'], `${path}.locked`),
    lessons: readList(record['lessons'], `${path}.lessons`, readLessonRow),
  };
}

function readNextLesson(value: unknown, path: string): NonNullable<LessonDetail['next']> {
  const record = readExact(value, path, ['id', 'number', 'title', 'locked']);
  return {
    id: readUuid(record['id'], `${path}.id`),
    number: readLessonNumber(record['number'], `${path}.number`),
    title: readText(record['title'], `${path}.title`),
    locked: readBoolean(record['locked'], `${path}.locked`),
  };
}

/** `GET /academy/lessons/{id}`: `lesson.default.json`. */
export function parseLessonResponse(data: unknown): LessonDetail {
  const body = readExact(data, 'body', ['lesson']);
  const path = 'body.lesson';
  const lesson = readExact(body['lesson'], path, [
    'id',
    'number',
    'title',
    'summary',
    'teacher',
    'module',
    'course',
    'durationSeconds',
    'positionSeconds',
    'completed',
    'supportText',
    'siblings',
    'nextModule',
    'next',
    'videoUrl',
  ]);

  return {
    id: readUuid(lesson['id'], `${path}.id`),
    number: readLessonNumber(lesson['number'], `${path}.number`),
    title: readText(lesson['title'], `${path}.title`),
    summary: readOptionalText(lesson['summary'], `${path}.summary`),
    teacher: readNullable(lesson['teacher'], `${path}.teacher`, readNickname),
    module: readLessonModule(lesson['module'], `${path}.module`),
    course: readLessonCourse(lesson['course'], `${path}.course`),
    durationSeconds: readSeconds(lesson['durationSeconds'], `${path}.durationSeconds`),
    positionSeconds: readSeconds(lesson['positionSeconds'], `${path}.positionSeconds`),
    completed: readBoolean(lesson['completed'], `${path}.completed`),
    supportText: readNullable(lesson['supportText'], `${path}.supportText`, readTitledRef),
    siblings: readList(lesson['siblings'], `${path}.siblings`, readLessonRow),
    nextModule: readNullable(lesson['nextModule'], `${path}.nextModule`, readNextModule),
    next: readNullable(lesson['next'], `${path}.next`, readNextLesson),
    videoUrl: readPattern(lesson['videoUrl'], `${path}.videoUrl`, videoUrlPattern, 'a /academy/videos/{videoId} address'),
  };
}

/** The XP one progress write may give: nothing, a lesson's +2, or a lesson's and its course's +15. */
const xpGains = [0, 2, 17] as const;

/** `PUT /academy/lessons/{id}/progress`, `POST /academy/lessons/{id}/complete`: `progress.*.json`. */
export function parseLessonProgressResponse(data: unknown): LessonProgress {
  const body = readExact(data, 'body', ['positionSeconds', 'furthestSeconds', 'completed', 'xpGained', 'courseCompleted']);
  const completed = readBoolean(body['completed'], 'body.completed');
  const courseCompleted = readBoolean(body['courseCompleted'], 'body.courseCompleted');
  const xpGained = xpGains.find((gain) => gain === body['xpGained']);

  if (xpGained === undefined) {
    fail('body.xpGained', 'one of 0, 2, 17');
  }
  if (courseCompleted && !completed) {
    fail('body.courseCompleted', 'false while the lesson is not completed');
  }
  return {
    positionSeconds: readSeconds(body['positionSeconds'], 'body.positionSeconds'),
    furthestSeconds: readSeconds(body['furthestSeconds'], 'body.furthestSeconds'),
    completed,
    xpGained,
    courseCompleted,
  };
}

const requestKeys = [
  'id',
  'teacher',
  'courseId',
  'courseTitle',
  'moduleId',
  'moduleTitle',
  'lessonNumber',
  'title',
  'summary',
  'durationSeconds',
  'sizeBytes',
  'status',
  'reason',
  'expiresAt',
  'lessonId',
  'videoId',
  'videoState',
  'createdAt',
  'decidedAt',
] as const;

function readVideoRequest(value: unknown, path: string): VideoRequest {
  const record = readExact(value, path, requestKeys);
  const status = readOneOf(record['status'], videoRequestStatuses, `${path}.status`);
  const expiresAt = readNullable(record['expiresAt'], `${path}.expiresAt`, readInstant);

  if ((status === 'approved') !== (expiresAt !== null)) {
    fail(`${path}.expiresAt`, 'an instant exactly while the request is approved');
  }
  return {
    id: readUuid(record['id'], `${path}.id`),
    teacher: readPerson(record['teacher'], `${path}.teacher`),
    courseId: readUuid(record['courseId'], `${path}.courseId`),
    courseTitle: readText(record['courseTitle'], `${path}.courseTitle`),
    moduleId: readUuid(record['moduleId'], `${path}.moduleId`),
    moduleTitle: readText(record['moduleTitle'], `${path}.moduleTitle`),
    lessonNumber: readLessonNumber(record['lessonNumber'], `${path}.lessonNumber`),
    title: readText(record['title'], `${path}.title`),
    summary: readOptionalText(record['summary'], `${path}.summary`),
    durationSeconds: readPosition(record['durationSeconds'], `${path}.durationSeconds`),
    sizeBytes: readPosition(record['sizeBytes'], `${path}.sizeBytes`),
    status,
    reason: readNullable(record['reason'], `${path}.reason`, readText),
    expiresAt,
    lessonId: readNullable(record['lessonId'], `${path}.lessonId`, readUuid),
    videoId: readNullable(record['videoId'], `${path}.videoId`, readUuid),
    videoState: readNullable(record['videoState'], `${path}.videoState`, (state, statePath) =>
      readOneOf(state, videoStates, statePath),
    ),
    createdAt: readInstant(record['createdAt'], `${path}.createdAt`),
    decidedAt: readNullable(record['decidedAt'], `${path}.decidedAt`, readInstant),
  };
}

function readLimits(value: unknown, path: string): VideoLimits {
  const record = readExact(value, path, ['maxDurationSeconds', 'maxSizeBytes', 'maxVideosPerModule']);
  return {
    maxDurationSeconds: readInteger(record['maxDurationSeconds'], `${path}.maxDurationSeconds`, 60, 7200),
    maxSizeBytes: readInteger(record['maxSizeBytes'], `${path}.maxSizeBytes`, 10_485_760, 1_610_612_736),
    maxVideosPerModule: readInteger(record['maxVideosPerModule'], `${path}.maxVideosPerModule`, 1, 30),
  };
}

function readSpaceFields(record: Readonly<Record<string, unknown>>, path: string): VideoSpace {
  return {
    usedBytes: readCount(record['usedBytes'], `${path}.usedBytes`),
    ceilingBytes: readPosition(record['ceilingBytes'], `${path}.ceilingBytes`),
    paused: readBoolean(record['paused'], `${path}.paused`),
  };
}

function readTeachingCourse(value: unknown, path: string): TeachingCourse {
  const record = readExact(value, path, ['id', 'title', 'modules']);
  return {
    id: readUuid(record['id'], `${path}.id`),
    title: readText(record['title'], `${path}.title`),
    modules: readList(record['modules'], `${path}.modules`, (module, modulePath) => {
      const fields = readExact(module, modulePath, ['id', 'title', 'lessons', 'limit']);
      return {
        id: readUuid(fields['id'], `${modulePath}.id`),
        title: readText(fields['title'], `${modulePath}.title`),
        lessons: readCount(fields['lessons'], `${modulePath}.lessons`),
        limit: readInteger(fields['limit'], `${modulePath}.limit`, 1, 30),
      };
    }),
  };
}

/** `GET /academy/teaching`: `teaching.default.json`, `teaching.first-time.json`, `teaching.paused.json`. */
export function parseTeachingResponse(data: unknown): TeachingResponse {
  const body = readExact(data, 'body', ['courses', 'requests', 'limits', 'space', 'termAccepted']);
  return {
    courses: readList(body['courses'], 'body.courses', readTeachingCourse),
    requests: readList(body['requests'], 'body.requests', readVideoRequest),
    limits: readLimits(body['limits'], 'body.limits'),
    space: readSpaceFields(readExact(body['space'], 'body.space', ['usedBytes', 'ceilingBytes', 'paused']), 'body.space'),
    termAccepted: readBoolean(body['termAccepted'], 'body.termAccepted'),
  };
}

/** `video-request.created.json`, `video-request.approved.json`, `video-request.refused.json`: `{ "request": … }`. */
export function parseVideoRequestResponse(data: unknown): VideoRequest {
  const body = readExact(data, 'body', ['request']);
  return readVideoRequest(body['request'], 'body.request');
}

/** `upload.reserved.json`. */
export function parseUploadReservation(data: unknown): UploadReservation {
  const body = readExact(data, 'body', ['videoId', 'partSize', 'partCount']);
  return {
    videoId: readUuid(body['videoId'], 'body.videoId'),
    partSize: readPosition(body['partSize'], 'body.partSize'),
    partCount: readInteger(body['partCount'], 'body.partCount', 1, 10_000),
  };
}

/** `upload.ready.json`. */
export function parseUploadCompleted(data: unknown): { readonly state: 'ready' } {
  const body = readExact(data, 'body', ['state']);
  return { state: readOneOf(body['state'], ['ready'] as const, 'body.state') };
}

/** `video-invalid.json`: the one error body with more than `error` (README, reading 14). */
export function parseVideoInvalid(data: unknown): VideoInvalid {
  const body = readExact(data, 'body', ['error', 'reason']);
  return {
    error: readString(body['error'], 'body.error'),
    reason: readOneOf(body['reason'], videoInvalidReasons, 'body.reason'),
  };
}

function readAdminCourseSummary(value: unknown, path: string): AdminCourseSummary {
  const record = readExact(value, path, ['id', 'title', 'status', 'teacher', 'lessons', 'lessonsWithVideo']);
  const lessons = readCount(record['lessons'], `${path}.lessons`);
  return {
    id: readUuid(record['id'], `${path}.id`),
    title: readText(record['title'], `${path}.title`),
    status: readOneOf(record['status'], publishStatuses, `${path}.status`),
    teacher: readNullable(record['teacher'], `${path}.teacher`, readNickname),
    lessons,
    lessonsWithVideo: readInteger(record['lessonsWithVideo'], `${path}.lessonsWithVideo`, 0, lessons),
  };
}

function readAdminTrack(value: unknown, path: string): AdminTrack {
  const record = readExact(value, path, [
    'id',
    'title',
    'description',
    'levelId',
    'levelName',
    'status',
    'version',
    'publishedAt',
    'courses',
  ]);
  return {
    id: readUuid(record['id'], `${path}.id`),
    title: readText(record['title'], `${path}.title`),
    description: readOptionalText(record['description'], `${path}.description`),
    levelId: readNullable(record['levelId'], `${path}.levelId`, readLevelId),
    levelName: readNullable(record['levelName'], `${path}.levelName`, readText),
    status: readOneOf(record['status'], publishStatuses, `${path}.status`),
    version: readVersion(record['version'], `${path}.version`),
    publishedAt: readNullable(record['publishedAt'], `${path}.publishedAt`, readInstant),
    courses: readList(record['courses'], `${path}.courses`, readAdminCourseSummary),
  };
}

/** `GET /admin/academy`: `admin-academy.default.json`. */
export function parseAdminAcademyResponse(data: unknown): AdminAcademyResponse {
  const body = readExact(data, 'body', ['space', 'limits', 'requests', 'tracks', 'looseCourses', 'teachers', 'supportTexts']);
  const space = readExact(body['space'], 'body.space', ['usedBytes', 'ceilingBytes', 'storedSeconds', 'paused']);
  return {
    space: { ...readSpaceFields(space, 'body.space'), storedSeconds: readCount(space['storedSeconds'], 'body.space.storedSeconds') },
    limits: readLimits(body['limits'], 'body.limits'),
    requests: readList(body['requests'], 'body.requests', readVideoRequest),
    tracks: readList(body['tracks'], 'body.tracks', readAdminTrack),
    looseCourses: readList(body['looseCourses'], 'body.looseCourses', readAdminCourseSummary),
    teachers: readList(body['teachers'], 'body.teachers', readPerson),
    supportTexts: readList(body['supportTexts'], 'body.supportTexts', readTitledRef),
  };
}

/** `admin-track.default.json`, `admin-track.created.json`: `{ "track": … }`. */
export function parseAdminTrackResponse(data: unknown): AdminTrack {
  const body = readExact(data, 'body', ['track']);
  return readAdminTrack(body['track'], 'body.track');
}

function readCourseAudience(value: unknown, path: string): CourseAudience {
  const record = readExact(value, path, ['levelAndPlan', 'roleIds']);
  const levelAndPlan = readNullable(record['levelAndPlan'], `${path}.levelAndPlan`, (rule, rulePath) => {
    const fields = readExact(rule, rulePath, ['minLevelId', 'minPlanId']);
    return {
      minLevelId: readLevelId(fields['minLevelId'], `${rulePath}.minLevelId`),
      minPlanId: readLevelId(fields['minPlanId'], `${rulePath}.minPlanId`),
    };
  });
  const roleIds = readArray(record['roleIds'], `${path}.roleIds`).map((id, index) =>
    readUuid(id, `${path}.roleIds[${String(index)}]`),
  );

  if (new Set(roleIds).size !== roleIds.length) {
    fail(`${path}.roleIds`, 'role ids used once each');
  }
  if (levelAndPlan === null && roleIds.length === 0) {
    fail(path, 'a level and plan or at least one role');
  }
  return { levelAndPlan, roleIds };
}

function readAdminLesson(value: unknown, path: string): AdminLesson {
  const record = readExact(value, path, [
    'id',
    'number',
    'title',
    'summary',
    'durationSeconds',
    'teacher',
    'supportText',
    'videoState',
    'visible',
    'version',
  ]);
  return {
    id: readUuid(record['id'], `${path}.id`),
    number: readLessonNumber(record['number'], `${path}.number`),
    title: readText(record['title'], `${path}.title`),
    summary: readOptionalText(record['summary'], `${path}.summary`),
    durationSeconds: readNullable(record['durationSeconds'], `${path}.durationSeconds`, readSeconds),
    teacher: readNullable(record['teacher'], `${path}.teacher`, readPerson),
    supportText: readNullable(record['supportText'], `${path}.supportText`, readTitledRef),
    videoState: readNullable(record['videoState'], `${path}.videoState`, (state, statePath) =>
      readOneOf(state, videoStates, statePath),
    ),
    visible: readBoolean(record['visible'], `${path}.visible`),
    version: readVersion(record['version'], `${path}.version`),
  };
}

function readAdminModule(value: unknown, path: string): AdminModule {
  const record = readExact(value, path, ['id', 'title', 'version', 'lessons']);
  return {
    id: readUuid(record['id'], `${path}.id`),
    title: readText(record['title'], `${path}.title`),
    version: readVersion(record['version'], `${path}.version`),
    lessons: readList(record['lessons'], `${path}.lessons`, readAdminLesson),
  };
}

/** `admin-course.default.json`, `admin-course.created.json`: `{ "course": … }`. */
export function parseAdminCourseResponse(data: unknown): AdminCourse {
  const body = readExact(data, 'body', ['course']);
  const path = 'body.course';
  const course = readExact(body['course'], path, [
    'id',
    'trackId',
    'position',
    'title',
    'description',
    'teacher',
    'progression',
    'supportText',
    'audience',
    'coverUrl',
    'status',
    'version',
    'publishedAt',
    'updatedAt',
    'modules',
  ]);
  const trackId = readNullable(course['trackId'], `${path}.trackId`, readUuid);
  const position = readNullable(course['position'], `${path}.position`, readPosition);

  if ((trackId === null) !== (position === null)) {
    fail(`${path}.position`, 'a position exactly when the course is in a track');
  }
  return {
    id: readUuid(course['id'], `${path}.id`),
    trackId,
    position,
    title: readText(course['title'], `${path}.title`),
    description: readOptionalText(course['description'], `${path}.description`),
    teacher: readNullable(course['teacher'], `${path}.teacher`, readPerson),
    progression: readOneOf(course['progression'], progressions, `${path}.progression`),
    supportText: readNullable(course['supportText'], `${path}.supportText`, readTitledRef),
    audience: readNullable(course['audience'], `${path}.audience`, readCourseAudience),
    coverUrl: readNullable(course['coverUrl'], `${path}.coverUrl`, readCoverUrl),
    status: readOneOf(course['status'], publishStatuses, `${path}.status`),
    version: readVersion(course['version'], `${path}.version`),
    publishedAt: readNullable(course['publishedAt'], `${path}.publishedAt`, readInstant),
    updatedAt: readInstant(course['updatedAt'], `${path}.updatedAt`),
    modules: readList(course['modules'], `${path}.modules`, readAdminModule),
  };
}

/** `video-limits.default.json`: `{ "limits": … }`. */
export function parseVideoLimitsResponse(data: unknown): VideoLimits {
  const body = readExact(data, 'body', ['limits']);
  return readLimits(body['limits'], 'body.limits');
}
