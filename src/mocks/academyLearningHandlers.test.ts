import { getResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import courseDefault from '../../contracts/academy/v1/course.default.json';
import lessonLocked from '../../contracts/academy/v1/lesson-locked.json';
import notFound from '../../contracts/academy/v1/not-found.json';
import progressCompleted from '../../contracts/academy/v1/progress.completed.json';
import progressCourseCompleted from '../../contracts/academy/v1/progress.course-completed.json';
import progressDefault from '../../contracts/academy/v1/progress.default.json';
import unauthorized from '../../contracts/auth/v1/unauthorized.json';
import { parseLessonResponse } from '../features/academia/api/recordedCoursesContract';
import { learningErrors, learningPaths } from '../features/academia/cursos/api/learningApi';
import { academyLearningHandlers, readLearningScenario } from './academyLearningHandlers';
import { issueMockSession } from './sessionHandlers';

const ids = {
  done: '2f8a1c40-6d2e-4f3a-9b04-7c8d9e0f1a01',
  current: '2f8a1c40-6d2e-4f3a-9b04-7c8d9e0f1a03',
  pests: '2f8a1c40-6d2e-4f3a-9b04-7c8d9e0f1a04',
  pruning: '2f8a1c40-6d2e-4f3a-9b04-7c8d9e0f1a05',
  missing: '00000000-0000-4000-8000-000000000000',
};

function request(method: string, path: string, body?: unknown, token: string | null = issueMockSession()): Request {
  return new Request(new URL(path, window.location.origin), {
    method,
    headers: { 'Content-Type': 'application/json', ...(token === null ? {} : { Authorization: `Bearer ${token}` }) },
    body: body === undefined ? null : typeof body === 'string' ? body : JSON.stringify(body),
  });
}

async function answer(sent: Request, handlers = academyLearningHandlers()) {
  const response = await getResponse(handlers, sent);

  if (response === undefined) {
    throw new Error(`No handler answered ${sent.method} ${sent.url}`);
  }
  const body: unknown = sent.url.includes('/videos/') ? null : await response.json();
  return { status: response.status, body };
}

describe('academyLearningHandlers', () => {
  it('reads its scenario from the address', () => {
    expect(readLearningScenario('error')).toBe('error');
    expect(readLearningScenario('nope')).toBe('default');
    expect(readLearningScenario(null)).toBe('default');
  });

  it('tells the screens the errors they look for', () => {
    expect(learningErrors.notFound).toBe(notFound.body.error);
    expect(learningErrors.lessonLocked).toBe(lessonLocked.body.error);
  });

  it('refuses without a live session, and in the expired scenario', async () => {
    expect((await answer(request('GET', learningPaths.course(courseDefault.body.course.id), undefined, null))).status).toBe(unauthorized.status);
    expect(
      (await answer(request('GET', learningPaths.course(courseDefault.body.course.id)), academyLearningHandlers({ learning: 'default', session: 'expired' })))
        .status,
    ).toBe(unauthorized.status);
  });

  it('answers 503 on every route in the error scenario', async () => {
    const handlers = academyLearningHandlers({ learning: 'error' });

    for (const sent of [
      request('GET', learningPaths.course(courseDefault.body.course.id)),
      request('GET', learningPaths.lesson(ids.current)),
      request('PUT', learningPaths.progress(ids.current), { positionSeconds: 10 }),
      request('POST', learningPaths.complete(ids.current)),
    ]) {
      expect((await answer(sent, handlers)).status).toBe(503);
    }
  });

  it('builds the lessons the fixture does not hold from their course', async () => {
    const { status, body } = await answer(request('GET', learningPaths.lesson(ids.pests)));
    const lesson = parseLessonResponse(body);

    expect(status).toBe(200);
    expect(lesson.next).toEqual({ id: ids.pruning, number: '3.5', title: 'Poda e desfolha', locked: true });
    expect(lesson.nextModule?.number).toBe(3);
    expect(lesson.siblings.map((row) => row.number)).toEqual(['3.3', '3.4']);
  });

  it('answers 404 for what does not exist and 403 for a locked lesson', async () => {
    for (const sent of [
      request('GET', learningPaths.lesson(ids.missing)),
      request('PUT', learningPaths.progress(ids.missing), { positionSeconds: 1 }),
      request('POST', learningPaths.complete(ids.missing)),
      request('GET', '/academy/videos/6e3d2b50-7f4a-4b5c-8d16-9e0f1a2b3c03'),
    ]) {
      expect((await answer(sent)).status).toBe(404);
    }
    for (const sent of [
      request('GET', learningPaths.lesson(ids.pruning)),
      request('PUT', learningPaths.progress(ids.pruning), { positionSeconds: 1 }),
      request('POST', learningPaths.complete(ids.pruning)),
    ]) {
      expect(await answer(sent)).toEqual({ status: 403, body: lessonLocked.body });
    }
  });

  it('completes a lesson watched to 90 %, and the course on its last lesson', async () => {
    expect((await answer(request('PUT', learningPaths.progress(ids.current), { positionSeconds: 100 }))).body).toEqual(progressDefault.body);
    expect((await answer(request('PUT', learningPaths.progress(ids.current), '[]'))).body).toEqual(progressDefault.body);
    expect((await answer(request('PUT', learningPaths.progress(ids.current), 'not json'))).body).toEqual(progressDefault.body);
    expect((await answer(request('PUT', learningPaths.progress(ids.done), { positionSeconds: 842 }))).body).toEqual(progressDefault.body);
    expect((await answer(request('PUT', learningPaths.progress(ids.pests), { positionSeconds: 900 }))).body).toEqual(progressCompleted.body);
    expect((await answer(request('POST', learningPaths.complete(ids.current)))).body).toEqual(progressCompleted.body);
    expect((await answer(request('POST', learningPaths.complete('2f8a1c40-6d2e-4f3a-9b04-7c8d9e0f1a22')))).body).toEqual(
      progressCourseCompleted.body,
    );
  });
});
