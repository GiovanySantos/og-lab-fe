import { getResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import coursesDefault from '../../contracts/academy/v1/courses.default.json';
import loginInvalidCredentials from '../../contracts/auth/v1/login.invalid-credentials.json';
import unauthorized from '../../contracts/auth/v1/unauthorized.json';
import { academyPaths } from '../features/academia/api/academyQueries';
import { type AuthConfig, mockAuthConfig, readDevAuthSource } from '../features/auth/authConfig';
import { liveJoinPath } from '../features/live/livePaths';
import { devHandlers } from './devHandlers';
import { issueMockSession } from './mockSessions';

const mockSource = readDevAuthSource({});
const localSource = readDevAuthSource({
  VITE_SUPABASE_URL: 'http://127.0.0.1:54321',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_local_test',
});
const gotruePaths = [
  '/token?grant_type=password',
  '/token?grant_type=refresh_token',
  '/logout?scope=local',
];

function gotrueRequest(config: AuthConfig, path: string): Request {
  return new Request(`${config.url}/auth/v1${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: config.publishableKey },
    body: JSON.stringify({ email: 'ana@example.com', password: 'x' }),
  });
}

function academyRequest(path: string, token?: string): Request {
  const headers: Record<string, string> = token === undefined ? {} : { Authorization: `Bearer ${token}` };
  return new Request(new URL(path, window.location.origin), { headers });
}

describe('devHandlers', () => {
  it('reads both sources as their kinds', () => {
    expect(mockSource.kind).toBe('mock');
    expect(localSource).toMatchObject({ kind: 'local', config: { url: 'http://127.0.0.1:54321' } });
  });

  it.each(['', 'login=invalid-credentials'])(
    'leaves the local GoTrue unanswered with the local Supabase (%s)',
    async (search) => {
      const handlers = devHandlers(new URLSearchParams(search), localSource);

      for (const path of gotruePaths) {
        const request = gotrueRequest(localSource.config, path);

        await expect(getResponse(handlers, request)).resolves.toBeUndefined();
      }
    },
  );

  it('answers the mock origin as before with the auth mock, login= included', async () => {
    const signIn = '/token?grant_type=password';

    const signedIn = await getResponse(
      devHandlers(new URLSearchParams(), mockSource),
      gotrueRequest(mockAuthConfig, signIn),
    );
    expect(signedIn?.status).toBe(200);

    const refused = await getResponse(
      devHandlers(new URLSearchParams('login=invalid-credentials'), mockSource),
      gotrueRequest(mockAuthConfig, signIn),
    );
    expect(refused?.status).toBe(loginInvalidCredentials.status);
    await expect(refused?.json()).resolves.toEqual(loginInvalidCredentials.body);

    const loggedOut = await getResponse(
      devHandlers(new URLSearchParams(), mockSource),
      gotrueRequest(mockAuthConfig, '/logout?scope=local'),
    );
    expect(loggedOut?.status).toBe(204);
  });

  it.each([
    ['the auth mock', mockSource, Object.values(academyPaths)],
    ['the local Supabase', localSource, [academyPaths.courses]],
  ])('answers the academy paths it mocks with %s', async (_name, source, paths) => {
    const handlers = devHandlers(new URLSearchParams(), source);

    for (const path of paths) {
      const response = await getResponse(handlers, academyRequest(path));

      expect(response?.status).toBe(unauthorized.status);
      await expect(response?.json()).resolves.toEqual(unauthorized.body);
    }
  });

  it('lets the live class list and join through to og-lab-be with the local Supabase', async () => {
    const handlers = devHandlers(new URLSearchParams('liveClasses=error&liveJoin=forbidden'), localSource);
    const join = new Request(new URL(liveJoinPath('lvc_4h7q1r'), window.location.origin), { method: 'POST' });

    await expect(getResponse(handlers, academyRequest(academyPaths.liveClasses))).resolves.toBeUndefined();
    await expect(getResponse(handlers, join)).resolves.toBeUndefined();
  });

  it('serves the academy scenarios to a live mock token with the auth mock', async () => {
    const token = issueMockSession().accessToken;
    const handlers = devHandlers(new URLSearchParams('courses=default'), mockSource);

    const response = await getResponse(handlers, academyRequest(academyPaths.courses, token));

    expect(response?.status).toBe(200);
    await expect(response?.json()).resolves.toEqual(coursesDefault.body);
  });
});
