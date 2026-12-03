import { getResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import coursesDefault from '../../contracts/academy/v1/courses.default.json';
import unauthorized from '../../contracts/auth/v1/unauthorized.json';
import createInvalidCredentials from '../../contracts/session/v1/create.invalid-credentials.json';
import { academyPaths } from '../features/academia/api/academyQueries';
import { sessionPaths } from '../features/auth/authClient';
import { adminPaths } from '../features/gestao/api/adminApi';
import { liveJoinPath } from '../features/live/livePaths';
import { devHandlers } from './devHandlers';
import { issueMockSession } from './sessionHandlers';

function post(path: string, body: unknown = {}): Request {
  return new Request(new URL(path, window.location.origin), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function get(path: string, token?: string): Request {
  const headers: Record<string, string> = token === undefined ? {} : { Authorization: `Bearer ${token}` };
  return new Request(new URL(path, window.location.origin), { headers });
}

const signInBody = { email: 'ana.souza@example.com', password: 'x', remember: false };

describe('devHandlers', () => {
  it('answers the session routes with the mocks, login= included', async () => {
    const signedIn = await getResponse(devHandlers(new URLSearchParams(), 'mock'), post(sessionPaths.create, signInBody));
    expect(signedIn?.status).toBe(200);

    const refused = await getResponse(
      devHandlers(new URLSearchParams('login=invalid-credentials'), 'mock'),
      post(sessionPaths.create, signInBody),
    );
    expect(refused?.status).toBe(createInvalidCredentials.status);
    await expect(refused?.json()).resolves.toEqual(createInvalidCredentials.body);
  });

  it('serves the academy scenarios to a live mock token, and 401 without one', async () => {
    const handlers = devHandlers(new URLSearchParams('courses=default'), 'mock');

    const served = await getResponse(handlers, get(academyPaths.courses, issueMockSession()));
    expect(served?.status).toBe(200);
    await expect(served?.json()).resolves.toEqual(coursesDefault.body);

    const refused = await getResponse(handlers, get(academyPaths.courses));
    expect(refused?.status).toBe(unauthorized.status);
  });

  it('with session=expired, refuses the courses even to a live mock token', async () => {
    const handlers = devHandlers(new URLSearchParams('session=expired'), 'mock');

    const refused = await getResponse(handlers, get(academyPaths.courses, issueMockSession()));

    expect(refused?.status).toBe(unauthorized.status);
    await expect(refused?.json()).resolves.toEqual(unauthorized.body);
  });

  it('answers the staff routes with the mocks', async () => {
    const response = await getResponse(devHandlers(new URLSearchParams(), 'mock'), get(adminPaths.roles));

    expect(response?.status).toBe(401);
  });

  it('with dev:be, mocks only the courses and lets every backend route through to og-lab-be', async () => {
    const handlers = devHandlers(new URLSearchParams('session=expired&admin=error&liveJoin=forbidden'), 'be');
    const passThrough = [
      post(sessionPaths.create, signInBody),
      post(sessionPaths.refresh),
      post(sessionPaths.logout),
      post(sessionPaths.password, { newPassword: 'x' }),
      get(adminPaths.roles),
      get(`${adminPaths.accounts}?page=1`),
      get(academyPaths.liveClasses),
      post(liveJoinPath('lvc_4h7q1r')),
    ];

    for (const request of passThrough) {
      await expect(getResponse(handlers, request)).resolves.toBeUndefined();
    }
  });

  it('with dev:be, asks og-lab-be about the courses even with session=expired', async () => {
    const backend = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ liveClasses: [] }));
    const handlers = devHandlers(new URLSearchParams('session=expired'), 'be');

    const served = await getResponse(handlers, get(academyPaths.courses, 'be-access-token'));

    expect(backend).toHaveBeenCalledOnce();
    expect(served?.status).toBe(200);
    await expect(served?.json()).resolves.toEqual(coursesDefault.body);
  });
});
