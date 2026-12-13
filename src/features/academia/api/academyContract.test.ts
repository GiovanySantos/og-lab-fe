import { describe, expect, it } from 'vitest';

import courseDefault from '../../../../contracts/academy/v1/course.default.json';
import coursesDefault from '../../../../contracts/academy/v1/courses.default.json';
import coursesEmpty from '../../../../contracts/academy/v1/courses.empty.json';
import coursesError from '../../../../contracts/academy/v1/courses.error.json';
import coverDefault from '../../../../contracts/academy/v1/cover.default.json';
import liveClassesDefault from '../../../../contracts/academy/v1/live-classes.default.json';
import liveClassesEmpty from '../../../../contracts/academy/v1/live-classes.empty.json';
import liveClassesError from '../../../../contracts/academy/v1/live-classes.error.json';
import playbackDefault from '../../../../contracts/academy/v1/playback.default.json';
import progressCompleted from '../../../../contracts/academy/v1/progress.completed.json';
import progressDefault from '../../../../contracts/academy/v1/progress.default.json';
import videoStream from '../../../../contracts/academy/v1/video.stream.json';
import {
  ContractError,
  type CoursePage,
  parseCourseBody,
  parseCoverBody,
  parseCoursesResponse,
  parseLiveClassesResponse,
  parsePlaybackBody,
  parseProgressBody,
} from './academyContract';
import { academyPaths, coursePaths, withLessonProgress } from './academyQueries';

const validCourse = {
  id: 'crs_1',
  title: 'Curso',
  lessonCount: 3,
  completedLessonCount: 1,
  progress: { status: 'inProgress', percent: 33 },
};

const validContinue = coursesDefault.body.continue;

const validLiveClass = {
  id: 'lvc_1',
  title: 'Aula',
  startsAt: '2026-11-12T19:00:00-03:00',
  status: 'scheduled',
};

/** A path builder as the contract writes it, `{id}` in its place. */
function documented(method: string, path: (id: string) => string): string {
  return `${method} ${path('id').replace('/id', '/{id}')}`;
}

describe('academy contract v1 fixtures', () => {
  it('name the endpoint the app calls', () => {
    for (const fixture of [coursesDefault, coursesEmpty]) {
      expect(fixture.endpoint).toBe(`GET ${academyPaths.courses}`);
    }
    for (const fixture of [liveClassesDefault, liveClassesEmpty, liveClassesError]) {
      expect(fixture.endpoint).toBe(`GET ${academyPaths.liveClasses}`);
    }
    expect(courseDefault.endpoint).toBe(documented('GET', coursePaths.course));
    expect(coverDefault.endpoint).toContain(documented('GET', coursePaths.cover));
    expect(playbackDefault.endpoint).toBe(documented('POST', coursePaths.playback));
    expect(videoStream.endpoint).toBe(documented('GET', coursePaths.video));
    for (const fixture of [progressDefault, progressCompleted]) {
      expect(fixture.endpoint).toContain(documented('PUT', coursePaths.progress));
      expect(fixture.endpoint).toContain(documented('PUT', coursePaths.completion));
    }
  });

  it('default courses cover the three progress states and the lesson to continue', () => {
    const { courses, continueLesson } = parseCoursesResponse(coursesDefault.body);

    expect(coursesDefault.status).toBe(200);
    expect(new Set(courses.map((course) => course.progress.status))).toEqual(
      new Set(['notStarted', 'inProgress', 'completed']),
    );
    expect(continueLesson).toEqual(validContinue);
  });

  it('the default course agrees with its own lessons and with the list', () => {
    const course = parseCourseBody(courseDefault.body);

    expect(course.lessons).toHaveLength(course.lessonCount);
    expect(course.lessons.filter((lesson) => lesson.completed)).toHaveLength(course.completedLessonCount);
    expect(coursesDefault.body.courses).toContainEqual({
      id: course.id,
      title: course.title,
      lessonCount: course.lessonCount,
      completedLessonCount: course.completedLessonCount,
      progress: course.progress,
    });
    expect(parseCoverBody(coverDefault.body).version).toBe(course.coverVersion);
  });

  it('the cover is a JPEG and the playback names this API own address', () => {
    expect(atob(parseCoverBody(coverDefault.body).jpegBase64).slice(0, 3)).toBe('\xff\xd8\xff');
    expect(parsePlaybackBody(playbackDefault.body)).toBe(coursePaths.video('1a000005-1111-4111-8111-000000000005'));
  });

  it('progress says the position and whether the lesson is completed, never how', () => {
    expect(parseProgressBody(progressDefault.body)).toEqual({ positionSeconds: 372, completed: false });
    expect(parseProgressBody(progressCompleted.body).completed).toBe(true);
  });

  it('default live classes cover the live and scheduled states', () => {
    const { liveClasses } = parseLiveClassesResponse(liveClassesDefault.body);

    expect(liveClassesDefault.status).toBe(200);
    expect(new Set(liveClasses.map((liveClass) => liveClass.status))).toEqual(
      new Set(['live', 'scheduled']),
    );
  });

  it('empty scenarios are valid empty lists', () => {
    expect(parseCoursesResponse(coursesEmpty.body)).toEqual({ courses: [], continueLesson: null });
    expect(parseLiveClassesResponse(liveClassesEmpty.body).liveClasses).toEqual([]);
  });

  it('error scenarios carry a non-2xx status and an error text', () => {
    for (const fixture of [coursesError, liveClassesError]) {
      expect(fixture.status).toBeGreaterThanOrEqual(400);
      expect(fixture.body.error).not.toHaveLength(0);
    }
  });
});

describe('academy contract v1 validation', () => {
  it.each([
    ['a body that is not an object', []],
    ['a missing list', { continue: null }],
    ['an empty title', { courses: [{ ...validCourse, title: '' }], continue: null }],
    ['a blank title', { courses: [{ ...validCourse, title: '   ' }], continue: null }],
    ['a repeated id', { courses: [validCourse, { ...validCourse, title: 'Outro curso' }], continue: null }],
    ['a fractional lesson count', { courses: [{ ...validCourse, lessonCount: 2.5 }], continue: null }],
    ['no completed count', { courses: [{ ...validCourse, completedLessonCount: undefined }], continue: null }],
    [
      'a percent above 100',
      { courses: [{ ...validCourse, progress: { status: 'completed', percent: 120 } }], continue: null },
    ],
    [
      'an unknown progress status',
      { courses: [{ ...validCourse, progress: { status: 'paused', percent: 10 } }], continue: null },
    ],
    ['no word on what to continue', { courses: [validCourse] }],
    ['a lesson to continue numbered zero', { courses: [], continue: { ...validContinue, lessonNumber: 0 } }],
  ])('rejects courses with %s', (_case, body) => {
    expect(() => parseCoursesResponse(body)).toThrow(ContractError);
  });

  it.each([
    ['a missing description', { description: undefined }],
    ['an empty cover version', { coverVersion: '' }],
    ['a lesson with no state', { lessons: [{ ...courseDefault.body.course.lessons[0], completed: 'yes' }] }],
    ['a lesson with a negative length', { lessons: [{ ...courseDefault.body.course.lessons[0], durationSeconds: -1 }] }],
  ])('rejects a course with %s', (_case, change) => {
    expect(() => parseCourseBody({ course: { ...courseDefault.body.course, ...change } })).toThrow(ContractError);
  });

  it('takes a course with no description and no cover', () => {
    const { description, coverVersion } = parseCourseBody({
      course: { ...courseDefault.body.course, description: '', coverVersion: null },
    });

    expect({ description, coverVersion }).toEqual({ description: '', coverVersion: null });
  });

  it('rejects a cover that is anything but Base64, since it becomes an address', () => {
    expect(() => parseCoverBody({ cover: { version: 'v', jpegBase64: 'AAAA" onerror="' } })).toThrow(ContractError);
  });

  it.each(['https://drive.google.com/file/d/1/view', '//evil.example/academy/lessons/1/video', '/academy/lessons/1/../video'])(
    'rejects %s as the address of a video',
    (videoUrl) => {
      expect(() => parsePlaybackBody({ playback: { videoUrl } })).toThrow(ContractError);
    },
  );

  it.each([
    ['a date without offset', { ...validLiveClass, startsAt: '2026-11-12T19:00:00' }],
    ['a UTC "Z" date instead of the local offset', { ...validLiveClass, startsAt: '2026-11-12T22:00:00Z' }],
    ['a date that is not ISO 8601', { ...validLiveClass, startsAt: '12/11/2026 19:00' }],
    ['a day that does not exist', { ...validLiveClass, startsAt: '2026-02-30T19:00:00-03:00' }],
    ['an hour that does not exist', { ...validLiveClass, startsAt: '2026-11-12T24:00:00-03:00' }],
    ['a minute that does not exist', { ...validLiveClass, startsAt: '2026-11-12T19:60:00-03:00' }],
    ['an ended status, not in v1', { ...validLiveClass, status: 'ended' }],
    ['a numeric id', { ...validLiveClass, id: 42 }],
    ['a blank title', { ...validLiveClass, title: ' \n ' }],
  ])('rejects live classes with %s', (_case, liveClass) => {
    expect(() => parseLiveClassesResponse({ liveClasses: [liveClass] })).toThrow(ContractError);
  });

  it('rejects live classes that repeat an id', () => {
    const repeated = { ...validLiveClass, title: 'Outra aula' };

    expect(() => parseLiveClassesResponse({ liveClasses: [validLiveClass, repeated] })).toThrow(
      ContractError,
    );
  });

  it('accepts a valid body', () => {
    expect(parseCoursesResponse({ courses: [validCourse], continue: null }).courses).toHaveLength(1);
    expect(parseLiveClassesResponse({ liveClasses: [validLiveClass] }).liveClasses).toHaveLength(1);
  });

  it('accepts a leap day and trims titles', () => {
    const { liveClasses } = parseLiveClassesResponse({
      liveClasses: [{ ...validLiveClass, title: '  Aula  ', startsAt: '2028-02-29T09:30-03:00' }],
    });

    expect(liveClasses[0]?.title).toBe('Aula');
    expect(liveClasses[0]?.startsAt).toBe('2028-02-29T09:30-03:00');
  });
});

describe('withLessonProgress', () => {
  const course = parseCourseBody(courseDefault.body);
  const all = (completed: boolean, positionSeconds = 0): CoursePage => ({
    ...course,
    lessons: course.lessons.map((lesson) => ({ ...lesson, completed, positionSeconds })),
  });
  const last = course.lessons.at(-1)?.id ?? '';

  it('counts the course again from its lessons', () => {
    const changed = withLessonProgress(course, last, { positionSeconds: 400, completed: true });

    expect(changed.completedLessonCount).toBe(5);
    expect(changed.progress).toEqual({ status: 'inProgress', percent: 63 });
    expect(changed.lessons.at(-1)).toMatchObject({ id: last, positionSeconds: 400, completed: true });
  });

  it('ends the course only with every lesson completed', () => {
    expect(withLessonProgress(all(true), last, { positionSeconds: 0, completed: true }).progress).toEqual({
      status: 'completed',
      percent: 100,
    });
    expect(withLessonProgress(all(true), last, { positionSeconds: 0, completed: false }).progress).toEqual({
      status: 'inProgress',
      percent: 88,
    });
  });

  it('goes back to not started when nothing was watched', () => {
    expect(withLessonProgress(all(false), last, { positionSeconds: 0, completed: false }).progress).toEqual({
      status: 'notStarted',
      percent: 0,
    });
  });
});
