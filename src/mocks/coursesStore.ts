import adminCoursesDefault from '../../contracts/academy/v1/admin-courses.default.json';
import courseDefault from '../../contracts/academy/v1/course.default.json';
import coverDefault from '../../contracts/academy/v1/cover.default.json';
import type {
  ContinueLesson,
  Cover,
  Course,
  CoursePage,
  CourseProgressStatus,
  LessonProgress,
} from '../features/academia/api/academyContract';
import { type Stretch, addStretch, watchedSeconds } from '../features/academia/player/watchedStretches';
import { type AdminCourse, type AdminLesson, type CourseStatus, parseAdminCourses } from '../features/gestao/courses/coursesContract';

/** The recorded courses in this page's memory, written by the management mock and read by the members'. */

interface StoredProgress extends LessonProgress {
  readonly stretches: readonly Stretch[];
  /** Grows with every report, so the newest one is what to continue. */
  readonly at: number;
}

interface CoursesState {
  courses: AdminCourse[];
  covers: Map<string, Cover>;
  /** By `${accountId}:${lessonId}`; a lesson never opened has the fixture's progress, or none. */
  progress: Map<string, StoredProgress>;
  /** Numbers the ids and versions made here. */
  nextId: number;
}

/** The fixture's reader, whose progress everyone starts from in the mocks. */
const seededProgress: ReadonlyMap<string, StoredProgress> = new Map([
  ...courseDefault.body.course.lessons
    .filter((lesson) => lesson.completed || lesson.positionSeconds > 0)
    .map(({ id, completed, positionSeconds }): [string, StoredProgress] => [
      id,
      { positionSeconds, completed, stretches: [], at: completed ? 1 : 2 },
    ]),
  ...(adminCoursesDefault.body.courses[2]?.lessons ?? []).map(({ id }): [string, StoredProgress] => [
    id,
    { positionSeconds: 0, completed: true, stretches: [], at: 0 },
  ]),
]);

function seed(): CoursesState {
  return {
    courses: [...parseAdminCourses(adminCoursesDefault.body).courses],
    covers: new Map([[courseDefault.body.course.id, coverDefault.body.cover]]),
    progress: new Map(),
    nextId: 3,
  };
}

let state = seed();

export function resetMockCourses(): void {
  state = seed();
}

export type CourseRefusal = 'notFound' | 'courseEmpty' | 'lastLesson' | 'stale';
export type CourseOutcome = { readonly ok: true; readonly course: AdminCourse } | { readonly ok: false; readonly refusal: CourseRefusal };

function newId(): string {
  state.nextId += 1;
  return `9f000000-2222-4222-8222-${String(state.nextId).padStart(12, '0')}`;
}

function progressOf(accountId: string, lessonId: string): StoredProgress | undefined {
  return state.progress.get(`${accountId}:${lessonId}`) ?? seededProgress.get(lessonId);
}

function published(): readonly AdminCourse[] {
  return state.courses.filter((course) => course.status === 'published');
}

function summary(course: AdminCourse, accountId: string): Course {
  const progress = course.lessons.map((lesson) => progressOf(accountId, lesson.id));
  const completed = progress.filter((item) => item?.completed === true).length;
  const all = completed === course.lessons.length;
  const status: CourseProgressStatus = all ? 'completed' : progress.some((item) => item !== undefined) ? 'inProgress' : 'notStarted';

  return {
    id: course.id,
    title: course.title,
    lessonCount: course.lessons.length,
    completedLessonCount: completed,
    progress: { status, percent: all ? 100 : Math.min(99, Math.round((completed / course.lessons.length) * 100)) },
  };
}

function continueLesson(accountId: string): ContinueLesson | null {
  const [latest] = published()
    .flatMap((course) =>
      course.lessons.map((lesson, index) => ({ course, index, at: progressOf(accountId, lesson.id)?.at ?? -1 })),
    )
    .filter(({ at }) => at > 0)
    .sort((one, other) => other.at - one.at || other.index - one.index);

  if (latest === undefined) {
    return null;
  }

  const { course } = latest;
  const index = course.lessons.findIndex(
    (lesson, position) => position >= latest.index && progressOf(accountId, lesson.id)?.completed !== true,
  );
  const lesson = course.lessons[index];

  return lesson === undefined
    ? null
    : {
        courseId: course.id,
        courseTitle: course.title,
        lessonId: lesson.id,
        lessonTitle: lesson.title,
        lessonNumber: index + 1,
        lessonCount: course.lessons.length,
        positionSeconds: progressOf(accountId, lesson.id)?.positionSeconds ?? 0,
        durationSeconds: lesson.durationSeconds,
      };
}

export function memberCourses(accountId: string) {
  return { courses: published().map((course) => summary(course, accountId)), continue: continueLesson(accountId) };
}

export function memberCourse(id: string, accountId: string): CoursePage | null {
  const course = published().find((item) => item.id === id);

  return course === undefined
    ? null
    : {
        ...summary(course, accountId),
        description: course.description,
        coverVersion: course.coverVersion,
        lessons: course.lessons.map(({ id: lessonId, title, durationSeconds }) => ({
          id: lessonId,
          title,
          durationSeconds,
          positionSeconds: progressOf(accountId, lessonId)?.positionSeconds ?? 0,
          completed: progressOf(accountId, lessonId)?.completed ?? false,
        })),
      };
}

/** A course's cover; a member finds only a published course's. */
export function courseCover(id: string, publishedOnly: boolean): Cover | null {
  const courses = publishedOnly ? published() : state.courses;
  return courses.some((course) => course.id === id) ? (state.covers.get(id) ?? null) : null;
}

export function publishedLesson(id: string): AdminLesson | null {
  return published().flatMap((course) => course.lessons).find((lesson) => lesson.id === id) ?? null;
}

function saveProgress(accountId: string, lessonId: string, progress: LessonProgress, stretches: readonly Stretch[]): LessonProgress {
  const at = Math.max(2, ...[...state.progress.values()].map((item) => item.at)) + 1;

  state.progress.set(`${accountId}:${lessonId}`, { ...progress, stretches, at });
  return progress;
}

/** What the server decides: the stretches inside the lesson, joined, and completed at 90 %. */
export function reportProgress(
  accountId: string,
  lesson: AdminLesson,
  positionSeconds: number,
  stretches: readonly Stretch[],
): LessonProgress {
  const before = progressOf(accountId, lesson.id);
  const length = lesson.durationSeconds;
  const seen = stretches.reduce(
    (all, { from, to }) => addStretch(all, Math.min(from, length), Math.min(to, length)),
    before?.stretches ?? [],
  );
  const completed = before?.completed === true || watchedSeconds(seen) >= length * 0.9;

  return saveProgress(accountId, lesson.id, { positionSeconds: Math.min(Math.round(positionSeconds), length), completed }, seen);
}

export function setCompletion(accountId: string, lesson: AdminLesson, completed: boolean): LessonProgress {
  const before = progressOf(accountId, lesson.id);

  return saveProgress(
    accountId,
    lesson.id,
    { positionSeconds: before?.positionSeconds ?? 0, completed },
    completed ? (before?.stretches ?? []) : [],
  );
}

export function adminCourses(): readonly AdminCourse[] {
  return state.courses;
}

function change(id: string, next: (course: AdminCourse) => AdminCourse): CourseOutcome {
  const course = state.courses.find((item) => item.id === id);

  if (course === undefined) {
    return { ok: false, refusal: 'notFound' };
  }

  const changed = next(course);
  state.courses = state.courses.map((item) => (item.id === id ? changed : item));
  return { ok: true, course: changed };
}

function storeCover(courseId: string, jpegBase64: string | null): string | null {
  if (jpegBase64 === null) {
    state.covers.delete(courseId);
    return null;
  }
  const version = newId();
  state.covers.set(courseId, { version, jpegBase64 });
  return version;
}

export function createCourse(title: string, description: string, jpegBase64: string | null): AdminCourse {
  const id = newId();
  const course: AdminCourse = { id, title, description, status: 'draft', coverVersion: storeCover(id, jpegBase64), lessons: [] };

  state.courses = [...state.courses, course];
  return course;
}

/** `jpegBase64` is `undefined` when the cover stays as it is. */
export function updateCourse(id: string, title: string, description: string, jpegBase64: string | null | undefined): CourseOutcome {
  return change(id, (course) => ({
    ...course,
    title,
    description,
    coverVersion: jpegBase64 === undefined ? course.coverVersion : storeCover(id, jpegBase64),
  }));
}

export function deleteCourse(id: string): boolean {
  const before = state.courses.length;

  state.courses = state.courses.filter((course) => course.id !== id);
  state.covers.delete(id);
  return state.courses.length < before;
}

export function setCourseStatus(id: string, status: CourseStatus): CourseOutcome {
  if (status === 'published' && state.courses.find((course) => course.id === id)?.lessons.length === 0) {
    return { ok: false, refusal: 'courseEmpty' };
  }
  return change(id, (course) => ({ ...course, status }));
}

export function addLesson(courseId: string, lesson: Omit<AdminLesson, 'id'>): CourseOutcome {
  return change(courseId, (course) => ({ ...course, lessons: [...course.lessons, { ...lesson, id: newId() }] }));
}

function courseOfLesson(lessonId: string): AdminCourse | undefined {
  return state.courses.find((course) => course.lessons.some((lesson) => lesson.id === lessonId));
}

export function updateLesson(id: string, lesson: Omit<AdminLesson, 'id'>): CourseOutcome {
  return change(courseOfLesson(id)?.id ?? '', (course) => ({
    ...course,
    lessons: course.lessons.map((item) => (item.id === id ? { ...lesson, id } : item)),
  }));
}

export function deleteLesson(id: string): CourseOutcome {
  const course = courseOfLesson(id);

  if (course?.status === 'published' && course.lessons.length === 1) {
    return { ok: false, refusal: 'lastLesson' };
  }
  return change(course?.id ?? '', (item) => ({ ...item, lessons: item.lessons.filter((lesson) => lesson.id !== id) }));
}

export function reorderLessons(courseId: string, lessonIds: readonly string[]): CourseOutcome {
  const course = state.courses.find((item) => item.id === courseId);
  const lessons = lessonIds.flatMap((id) => course?.lessons.find((lesson) => lesson.id === id) ?? []);

  if (course !== undefined && (lessons.length !== course.lessons.length || lessonIds.length !== lessons.length)) {
    return { ok: false, refusal: 'stale' };
  }
  return change(courseId, (item) => ({ ...item, lessons }));
}
