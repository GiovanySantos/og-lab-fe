// og-lab-be is a real `node:http` server here, so this file proves the wiring of `npm run dev:be`.
// Node's types reach only the `*.node.test.ts` files, through `tsconfig.test-node.json`.
import { type IncomingMessage, type ServerResponse, createServer } from 'node:http';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import coursesDefault from '../../contracts/academy/v1/courses.default.json';
import coursesError from '../../contracts/academy/v1/courses.error.json';
import passwordChangeRequired from '../../contracts/auth/v1/password-change-required.json';
import unauthorized from '../../contracts/auth/v1/unauthorized.json';
import { academyPaths } from '../features/academia/api/academyQueries';
import { server } from '../test/server';
import { academyHandlers } from './academyHandlers';
import { beAccessCheck, beCheckTimeoutMs } from './beAccessCheck';

const liveToken = 'be-access-token-1';
const pendingToken = 'be-access-token-pending';

type Answer = (response: ServerResponse) => void;

function answerJson(status: number, body: unknown): Answer {
  return (response) => {
    response.writeHead(status, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify(body));
  };
}

function header(request: IncomingMessage, name: string): string | undefined {
  const value = request.headers[name];
  return typeof value === 'string' ? value : undefined;
}

/** og-lab-be's `GET /academy/live-classes` on 127.0.0.1: it knows two tokens and records every request. */
async function startStandIn() {
  const seen: { readonly path: string | undefined; readonly authorization: string | undefined }[] = [];
  let override: Answer | null = null;

  const standIn = createServer((request, response) => {
    const authorization = header(request, 'authorization');
    seen.push({ path: request.url, authorization });

    const answer =
      override ??
      (authorization === `Bearer ${liveToken}`
        ? answerJson(200, { liveClasses: [] })
        : authorization === `Bearer ${pendingToken}`
          ? answerJson(403, passwordChangeRequired.body)
          : answerJson(401, unauthorized.body));
    answer(response);
  });

  await new Promise<void>((resolve) => {
    standIn.listen(0, '127.0.0.1', resolve);
  });
  const address = standIn.address();
  if (address === null || typeof address === 'string') {
    throw new Error('The stand-in has no TCP address');
  }

  return {
    origin: `http://127.0.0.1:${String(address.port)}`,
    seen,
    answerWith: (answer: Answer) => {
      override = answer;
    },
    close: () =>
      new Promise<void>((resolve) => {
        standIn.closeAllConnections();
        standIn.close(() => {
          resolve();
        });
      }),
  };
}

let standIn: Awaited<ReturnType<typeof startStandIn>>;

function mountCourses() {
  server.use(
    ...academyHandlers({ courses: 'default', liveClasses: 'default' }, beAccessCheck(standIn.origin), ['courses']),
  );
}

function getCourses(token?: string): Promise<Response> {
  const headers: Record<string, string> = token === undefined ? {} : { Authorization: `Bearer ${token}` };
  return fetch(new URL(academyPaths.courses, window.location.origin), { headers });
}

async function expectAnswer(response: Promise<Response>, fixture: { readonly status: number; readonly body: unknown }) {
  const settled = await response;
  expect(settled.status).toBe(fixture.status);
  await expect(settled.json()).resolves.toEqual(fixture.body);
}

beforeEach(async () => {
  standIn = await startStandIn();
});

afterEach(async () => {
  vi.useRealTimers();
  await standIn.close();
});

describe('the courses mock with dev:be', () => {
  it('serves the fixture to a token og-lab-be accepts, asking it past MSW', async () => {
    mountCourses();

    await expectAnswer(getCourses(liveToken), coursesDefault);
    // The setup fails any request no handler answers, so this one reached the stand-in by bypass().
    expect(standIn.seen).toEqual([{ path: academyPaths.liveClasses, authorization: `Bearer ${liveToken}` }]);
  });

  it('refuses a missing Bearer without asking the backend', async () => {
    mountCourses();

    await expectAnswer(getCourses(), unauthorized);
    expect(standIn.seen).toEqual([]);
  });

  it("passes on the backend's 401 and its 403 password-change-required", async () => {
    mountCourses();

    await expectAnswer(getCourses('unknown-token'), unauthorized);
    await expectAnswer(getCourses(pendingToken), passwordChangeRequired);
  });

  it.each<[string, Answer]>([
    ['a 503', answerJson(503, { error: 'Live class catalog is temporarily unavailable.' })],
    ['another 403', answerJson(403, { error: 'Request refused.' })],
    [
      'a 200 that is not JSON',
      (response) => {
        response.writeHead(500, { 'Content-Type': 'text/html' });
        response.end('<!doctype html>');
      },
    ],
  ])('fails closed with the courses 503 when the backend answers %s', async (_case, answer) => {
    standIn.answerWith(answer);
    mountCourses();

    await expectAnswer(getCourses(liveToken), coursesError);
  });

  it('fails closed once 5 s pass without an answer', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    standIn.answerWith(() => undefined);
    mountCourses();

    const response = getCourses(liveToken);
    await vi.waitFor(() => {
      expect(standIn.seen).toHaveLength(1);
    }, { interval: 1 });

    await vi.advanceTimersByTimeAsync(beCheckTimeoutMs);
    await expectAnswer(response, coursesError);
  });

  it('fails closed once the backend is gone', async () => {
    mountCourses();
    await standIn.close();

    await expectAnswer(getCourses(liveToken), coursesError);
  });
});
