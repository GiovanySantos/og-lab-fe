import { getResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import adminCourseDefault from '../../contracts/academy/v1/admin-course.default.json';
import adminCoursesDefault from '../../contracts/academy/v1/admin-courses.default.json';
import adminCoursesNotSetUp from '../../contracts/academy/v1/admin-courses.not-set-up.json';
import courseDefault from '../../contracts/academy/v1/course.default.json';
import coursesDefault from '../../contracts/academy/v1/courses.default.json';
import coursesError from '../../contracts/academy/v1/courses.error.json';
import coverDefault from '../../contracts/academy/v1/cover.default.json';
import invalidInput from '../../contracts/academy/v1/invalid-input.json';
import notFound from '../../contracts/academy/v1/not-found.json';
import stale from '../../contracts/academy/v1/stale.json';
import videoUnavailable from '../../contracts/academy/v1/video-unavailable.json';
import adminForbidden from '../../contracts/admin/v1/forbidden.json';
import unauthorized from '../../contracts/auth/v1/unauthorized.json';
import { academyPaths, coursePaths } from '../features/academia/api/academyQueries';
import { adminCoursePaths } from '../features/gestao/courses/coursesApi';
import { type CoursesScenarios, coursesHandlers, readVideosScenario } from './coursesHandlers';
import { brunoId, findMockAccount } from './mockDirectory';
import { issueMockSession } from './sessionHandlers';

const courseId = courseDefault.body.course.id;
const draftId = adminCoursesDefault.body.courses[3]?.id ?? '';
const draftLessonId = adminCoursesDefault.body.courses[3]?.lessons[0]?.id ?? '';
const lessonId = '1a000006-1111-4111-8111-000000000006';
const videoUrl = 'https://drive.google.com/file/d/1OgLabNewLesson0001/view';

/** Bruno, the admin, once his password is changed. */
function adminToken(): string {
  const bruno = findMockAccount(brunoId);
  if (bruno !== undefined) {
    bruno.mustChangePassword = false;
  }
  return issueMockSession(brunoId);
}

async function ask(
  method: string,
  path: string,
  { body, token = issueMockSession(), scenarios = { courses: 'default' } }: {
    readonly body?: unknown;
    readonly token?: string | null;
    readonly scenarios?: CoursesScenarios;
  } = {},
) {
  const request = new Request(new URL(path, window.location.origin), {
    method,
    headers: { 'Content-Type': 'application/json', ...(token === null ? {} : { Authorization: `Bearer ${token}` }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const response = await getResponse(coursesHandlers(scenarios), request);

  if (response === undefined) {
    throw new Error(`No handler answered ${method} ${path}`);
  }
  const text = await response.text();
  const data: unknown = text === '' ? null : JSON.parse(text);
  return { status: response.status, body: data };
}

const answerOf = ({ status, body }: { readonly status: number; readonly body: unknown }) => ({ status, body });

describe('the members routes', () => {
  it('answer the contract fixtures', async () => {
    await expect(ask('GET', academyPaths.courses)).resolves.toEqual(answerOf(coursesDefault));
    await expect(ask('GET', coursePaths.course(courseId))).resolves.toEqual(answerOf(courseDefault));
    await expect(ask('GET', coursePaths.cover(courseId))).resolves.toEqual(answerOf(coverDefault));
  });

  it('answer 401 without a session, and 503 in the error scenario', async () => {
    await expect(ask('GET', academyPaths.courses, { token: null })).resolves.toEqual(answerOf(unauthorized));
    await expect(ask('GET', academyPaths.courses, { scenarios: { courses: 'error' } })).resolves.toEqual(
      answerOf(coursesError),
    );
  });

  it('treat a draft as if it did not exist', async () => {
    for (const path of [coursePaths.course(draftId), coursePaths.cover(draftId)]) {
      await expect(ask('GET', path)).resolves.toEqual(answerOf(notFound));
    }
    await expect(ask('POST', coursePaths.playback(draftLessonId))).resolves.toEqual(answerOf(notFound));
    await expect(ask('PUT', coursePaths.completion(draftLessonId), { body: { completed: true } })).resolves.toEqual(
      answerOf(notFound),
    );
  });

  it('give the video only an address of their own, and 503 for the video itself', async () => {
    await expect(ask('POST', coursePaths.playback(lessonId))).resolves.toEqual({
      status: 200,
      body: { playback: { videoUrl: coursePaths.video(lessonId) } },
    });
    await expect(ask('GET', coursePaths.video(lessonId))).resolves.toEqual(answerOf(videoUnavailable));
  });

  it('complete a lesson at 90 % watched, however many reports it took, and not before', async () => {
    // 930 seconds long: 837 are 90 %.
    const report = (from: number, to: number) =>
      ask('PUT', coursePaths.progress(lessonId), { body: { positionSeconds: to, stretches: [{ from, to }] } });

    await report(0, 500);
    // The same stretch again counts once.
    await report(0, 500);
    await expect(report(500, 836)).resolves.toMatchObject({ body: { progress: { completed: false } } });
    await expect(report(836, 837)).resolves.toMatchObject({
      body: { progress: { positionSeconds: 837, completed: true } },
    });
  });

  it.each([
    ['a negative position', { positionSeconds: -1, stretches: [] }],
    ['a stretch backwards', { positionSeconds: 1, stretches: [{ from: 2, to: 1 }] }],
    ['an unknown key', { positionSeconds: 1, stretches: [], completed: true }],
  ])('refuse a report with %s', async (_case, body) => {
    await expect(ask('PUT', coursePaths.progress(lessonId), { body })).resolves.toEqual(answerOf(invalidInput));
  });
});

describe('the management routes', () => {
  it('answer the contract fixtures to an admin', async () => {
    const token = adminToken();

    await expect(ask('GET', adminCoursePaths.courses, { token })).resolves.toEqual(answerOf(adminCoursesDefault));
    await expect(
      ask('GET', adminCoursePaths.courses, { token, scenarios: { courses: 'empty', videos: 'not-set-up' } }),
    ).resolves.toEqual(answerOf(adminCoursesNotSetUp));
    expect(adminCoursesDefault.body.courses.map(({ id }) => id)).toContain(adminCourseDefault.body.course.id);
  });

  it.each([
    ['GET', adminCoursePaths.courses],
    ['POST', adminCoursePaths.courses],
    ['PATCH', adminCoursePaths.course(courseId)],
    ['DELETE', adminCoursePaths.course(courseId)],
    ['GET', adminCoursePaths.cover(courseId)],
    ['PUT', adminCoursePaths.status(courseId)],
    ['POST', adminCoursePaths.lessons(courseId)],
    ['PUT', adminCoursePaths.lessonOrder(courseId)],
    ['PATCH', adminCoursePaths.lesson(lessonId)],
    ['DELETE', adminCoursePaths.lesson(lessonId)],
    ['POST', adminCoursePaths.videoCheck],
  ])('refuse %s %s to anyone but an admin', async (method, path) => {
    await expect(ask(method, path)).resolves.toEqual(answerOf(adminForbidden));
  });

  it.each([
    ['POST', adminCoursePaths.courses, { title: '', description: '', coverJpegBase64: null }],
    ['POST', adminCoursePaths.courses, { title: 'Curso', description: '' }],
    ['PATCH', adminCoursePaths.course(courseId), { title: 'Curso' }],
    ['PATCH', adminCoursePaths.course(courseId), { title: 'Curso', description: '', coverJpegBase64: '<svg>' }],
    ['PUT', adminCoursePaths.status(courseId), { status: 'archived' }],
    ['POST', adminCoursePaths.lessons(courseId), { title: ' ', videoUrl }],
    ['POST', adminCoursePaths.videoCheck, { videoUrl: 'https://youtu.be/abc' }],
    ['PUT', adminCoursePaths.lessonOrder(courseId), { lessonIds: [1] }],
  ])('refuse %s %s with %o', async (method, path, body) => {
    await expect(ask(method, path, { token: adminToken(), body })).resolves.toEqual(answerOf(invalidInput));
  });

  it('answer 404 for what does not exist', async () => {
    const token = adminToken();
    const unknown = '00000000-0000-4000-8000-000000000000';

    for (const [method, path, body] of [
      ['DELETE', adminCoursePaths.course(unknown), undefined],
      ['GET', adminCoursePaths.cover(draftId), undefined],
      ['PUT', adminCoursePaths.status(unknown), { status: 'draft' }],
      ['DELETE', adminCoursePaths.lesson(unknown), undefined],
      ['PATCH', adminCoursePaths.lesson(unknown), { title: 'Aula', videoUrl }],
    ] as const) {
      await expect(ask(method, path, { token, body })).resolves.toEqual(answerOf(notFound));
    }
  });

  it('refuse an order that does not hold every lesson once', async () => {
    const [first] = courseDefault.body.course.lessons;

    await expect(
      ask('PUT', adminCoursePaths.lessonOrder(courseId), { token: adminToken(), body: { lessonIds: [first?.id] } }),
    ).resolves.toEqual(answerOf(stale));
  });

  it('show a course to members from the moment it is published', async () => {
    await ask('PUT', adminCoursePaths.status(draftId), { token: adminToken(), body: { status: 'published' } });

    await expect(ask('GET', coursePaths.course(draftId))).resolves.toMatchObject({ status: 200 });
  });
});

describe('readVideosScenario', () => {
  it('falls back to the default for anything unknown', () => {
    expect(readVideosScenario('not-set-up')).toBe('not-set-up');
    expect(readVideosScenario('x')).toBe('default');
    expect(readVideosScenario(null)).toBe('default');
  });
});
