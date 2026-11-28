// The stand-in for GoTrue is a real `node:http` server. Node's types reach only the
// `*.node.test.ts` files, through `tsconfig.test-node.json`; the app's typecheck never sees them.
import { type IncomingMessage, type ServerResponse, createServer } from 'node:http';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import coursesDefault from '../../contracts/academy/v1/courses.default.json';
import liveClassesDefault from '../../contracts/academy/v1/live-classes.default.json';
import unauthorized from '../../contracts/auth/v1/unauthorized.json';
import { academyPaths } from '../features/academia/api/academyQueries';
import type { AuthConfig } from '../features/auth/authConfig';
import { server } from '../test/server';
import { type SessionScenario, academyHandlers } from './academyHandlers';
import { goTrueUserCheck, goTrueUserTimeoutMs } from './goTrueUserCheck';

const publishableKey = 'sb_publishable_local_test';
const knownToken = 'local-access-token-1';

interface SeenRequest {
  readonly method: string | undefined;
  readonly path: string | undefined;
  readonly apikey: string | undefined;
  readonly authorization: string | undefined;
}

type Answer = (response: ServerResponse) => void;

function header(request: IncomingMessage, name: string): string | undefined {
  const value = request.headers[name];
  return typeof value === 'string' ? value : undefined;
}

function answerJson(status: number, body: unknown): Answer {
  return (response) => {
    response.writeHead(status, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify(body));
  };
}

/** The local GoTrue's `GET /auth/v1/user`, on 127.0.0.1: it knows some tokens and records every request. */
async function startStandIn() {
  const seen: SeenRequest[] = [];
  const liveTokens = new Set([knownToken]);
  let override: Answer | null = null;

  const standIn = createServer((request, response) => {
    const authorization = header(request, 'authorization');
    seen.push({
      method: request.method,
      path: request.url,
      apikey: header(request, 'apikey'),
      authorization,
    });

    const token = /^Bearer (\S+)$/.exec(authorization ?? '')?.[1] ?? '';
    const answer =
      override ??
      (liveTokens.has(token)
        ? answerJson(200, { id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated' })
        : answerJson(403, { code: 'bad_jwt', msg: 'invalid JWT' }));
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
    config: { url: `http://127.0.0.1:${String(address.port)}`, publishableKey } satisfies AuthConfig,
    seen,
    revoke: (token: string) => liveTokens.delete(token),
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

function mountAcademy(session: SessionScenario = 'default') {
  server.use(
    ...academyHandlers(
      { courses: 'default', liveClasses: 'default', session },
      goTrueUserCheck(standIn.config),
    ),
  );
}

function getAcademy(path: string, token?: string): Promise<Response> {
  const headers: Record<string, string> = token === undefined ? {} : { Authorization: `Bearer ${token}` };
  return fetch(new URL(path, window.location.origin), { headers });
}

async function expectUnauthorized(response: Promise<Response>) {
  const settled = await response;
  expect(settled.status).toBe(unauthorized.status);
  await expect(settled.json()).resolves.toEqual(unauthorized.body);
}

/** JWT-shaped, with the claims a GoTrue token has, built here so no token literal sits in the source. */
function plausibleJwt(): string {
  const part = (value: unknown) => btoa(JSON.stringify(value)).replace(/=+$/, '');
  const payload = { sub: '00000000-0000-4000-8000-000000000001', role: 'authenticated', exp: 4_102_444_800 };
  return [part({ alg: 'HS256', typ: 'JWT' }), part(payload), part('signature')].join('.');
}

beforeEach(async () => {
  standIn = await startStandIn();
});

afterEach(async () => {
  vi.useRealTimers();
  await standIn.close();
});

describe('goTrueUserCheck through the academy mock', () => {
  it('serves the fixtures to a token the local GoTrue knows, asking it past MSW', async () => {
    mountAcademy();

    const courses = await getAcademy(academyPaths.courses, knownToken);
    const liveClasses = await getAcademy(academyPaths.liveClasses, knownToken);

    expect(courses.status).toBe(200);
    await expect(courses.json()).resolves.toEqual(coursesDefault.body);
    await expect(liveClasses.json()).resolves.toEqual(liveClassesDefault.body);
    // The setup fails any request no handler answers, so these reached the stand-in by bypass().
    const asked = {
      method: 'GET',
      path: '/auth/v1/user',
      apikey: publishableKey,
      authorization: `Bearer ${knownToken}`,
    };
    expect(standIn.seen).toEqual([asked, asked]);
  });

  it('refuses a missing Bearer without asking GoTrue', async () => {
    mountAcademy();

    await expectUnauthorized(getAcademy(academyPaths.courses));
    expect(standIn.seen).toEqual([]);
  });

  it('refuses everything with session=expired without asking GoTrue', async () => {
    mountAcademy('expired');

    await expectUnauthorized(getAcademy(academyPaths.courses, knownToken));
    expect(standIn.seen).toEqual([]);
  });

  it.each([
    ['the publishable key', () => publishableKey],
    ['a plausible JWT GoTrue rejects', plausibleJwt],
  ])('refuses %s as the Bearer', async (_name, token) => {
    mountAcademy();

    await expectUnauthorized(getAcademy(academyPaths.courses, token()));
    expect(standIn.seen.map((request) => request.authorization)).toEqual([`Bearer ${token()}`]);
  });

  it('refuses a token at once after GoTrue revokes it: no cache', async () => {
    mountAcademy();
    expect((await getAcademy(academyPaths.courses, knownToken)).status).toBe(200);

    standIn.revoke(knownToken);

    await expectUnauthorized(getAcademy(academyPaths.courses, knownToken));
    expect(standIn.seen).toHaveLength(2);
  });

  it.each<[string, Answer]>([
    ['a 500', answerJson(500, { code: 'unexpected_failure' })],
    ['a 503', answerJson(503, { message: 'upstream unavailable' })],
    ['a 403 session_not_found', answerJson(403, { code: 'session_not_found' })],
    [
      'a 200 that is not JSON',
      (response) => {
        response.writeHead(200, { 'Content-Type': 'text/html' });
        response.end('<!doctype html>');
      },
    ],
    ['a 200 with {}', answerJson(200, {})],
    ['a 200 with an empty id', answerJson(200, { id: '' })],
    ['a 200 with a numeric id', answerJson(200, { id: 1 })],
  ])('refuses the token when GoTrue answers %s', async (_name, answer) => {
    standIn.answerWith(answer);
    mountAcademy();

    await expectUnauthorized(getAcademy(academyPaths.courses, knownToken));
    expect(standIn.seen).toHaveLength(1);
  });

  it('refuses the token once 5 s pass without an answer', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    standIn.answerWith(() => undefined);
    mountAcademy();
    let settled = false;

    const response = getAcademy(academyPaths.courses, knownToken).finally(() => {
      settled = true;
    });
    // Each failed check moves the fake clock 1 ms, so msw's delay() passes; far below 5 s.
    await vi.waitFor(() => {
      expect(standIn.seen).toHaveLength(1);
    }, { interval: 1 });
    expect(settled).toBe(false);

    await vi.advanceTimersByTimeAsync(goTrueUserTimeoutMs);
    await expectUnauthorized(response);
  });

  it('refuses the token once GoTrue is gone', async () => {
    mountAcademy();
    await standIn.close();

    await expectUnauthorized(getAcademy(academyPaths.courses, knownToken));
  });
});
