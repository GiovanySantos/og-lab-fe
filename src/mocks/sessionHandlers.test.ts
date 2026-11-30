import { getResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import createDefault from '../../contracts/session/v1/create.default.json';
import createInvalidCredentials from '../../contracts/session/v1/create.invalid-credentials.json';
import createMustChange from '../../contracts/session/v1/create.must-change-password.json';
import createRemember from '../../contracts/session/v1/create.remember.json';
import invalidInput from '../../contracts/session/v1/invalid-input.json';
import logoutDefault from '../../contracts/session/v1/logout.default.json';
import passwordNotRequired from '../../contracts/session/v1/password.not-required.json';
import passwordWeak from '../../contracts/session/v1/password.weak.json';
import refreshDefault from '../../contracts/session/v1/refresh.default.json';
import refreshNoSession from '../../contracts/session/v1/refresh.no-session.json';
import refreshRemember from '../../contracts/session/v1/refresh.remember.json';
import unavailable from '../../contracts/session/v1/unavailable.json';
import { sessionPaths } from '../features/auth/authClient';
import { parseSessionBody } from '../features/auth/authContract';
import { mockCookie, resetMockSessions, sessionHandlers } from './sessionHandlers';

function post(path: string, body: unknown, token?: string): Request {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token !== undefined) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return new Request(new URL(path, window.location.origin), { method: 'POST', headers, body: JSON.stringify(body) });
}

async function answer(request: Request) {
  const response = await getResponse(sessionHandlers(), request);

  if (response === undefined) {
    throw new Error(`No handler answered ${request.url}`);
  }
  return response;
}

/** The fixture's body with the mock's own access token, which is not JWT-shaped either. */
function withToken(fixture: { readonly body: { readonly session: object } }, accessToken: string) {
  return { session: { ...fixture.body.session, accessToken } };
}

/** The access token of a session body, read by the app's own validator. */
function tokenOf(body: unknown): string {
  return parseSessionBody(body)?.accessToken ?? '';
}

async function signIn(email: string, remember = false) {
  const response = await answer(post(sessionPaths.create, { email, password: 'x', remember }));
  const body: unknown = await response.json();
  return { response, body, token: tokenOf(body) };
}

describe('the session mock against contracts/session/v1', () => {
  it.each([
    ['Ana, not remembered', 'ana.souza@example.com', false, createDefault],
    ['Ana, remembered', 'ana.souza@example.com', true, createRemember],
    ['Bruno at his first sign-in', 'bruno.lima@example.com', false, createMustChange],
  ])('signs %s in with the fixture body, pinned headers and no Set-Cookie', async (_case, email, remember, fixture) => {
    const { response, body, token } = await signIn(email, remember);

    expect(response.status).toBe(200);
    expect(body).toEqual(withToken(fixture, token));
    expect(token).toMatch(/^mock-access-\d+$/);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.has('Set-Cookie')).toBe(false);
    expect(mockCookie()).toMatch(/^[A-Za-z0-9_-]{8,256}$/);
  });

  it('refuses an inactive account with the uniform 401 and a malformed body with the 400', async () => {
    const inactive = await answer(post(sessionPaths.create, { email: 'carla.mendes@example.com', password: 'x', remember: false }));
    expect(inactive.status).toBe(createInvalidCredentials.status);
    await expect(inactive.json()).resolves.toEqual(createInvalidCredentials.body);

    const malformed = await answer(post(sessionPaths.create, { email: 'ana.souza@example.com', password: 'x' }));
    expect(malformed.status).toBe(invalidInput.status);
    await expect(malformed.json()).resolves.toEqual(invalidInput.body);
  });

  it('rotates the cookie on refresh, with the fixture body of each kind of session', async () => {
    for (const [remember, fixture] of [
      [false, refreshDefault],
      [true, refreshRemember],
    ] as const) {
      await signIn('ana.souza@example.com', remember);
      const before = mockCookie();
      const response = await answer(post(sessionPaths.refresh, {}));
      const body: unknown = await response.json();

      expect(response.status).toBe(200);
      expect(body).toEqual(withToken(fixture, tokenOf(body)));
      expect(mockCookie()).not.toBe(before);
    }
  });

  it('answers the refresh without a cookie, and after «Sair», with the 401 that clears it', async () => {
    const empty = await answer(post(sessionPaths.refresh, {}));
    expect(empty.status).toBe(refreshNoSession.status);
    await expect(empty.json()).resolves.toEqual(refreshNoSession.body);

    const { token } = await signIn('ana.souza@example.com');
    const logout = await answer(post(sessionPaths.logout, {}, token));
    expect(logout.status).toBe(logoutDefault.status);
    expect(await logout.text()).toBe('');
    expect(mockCookie()).toBeNull();
    expect((await answer(post(sessionPaths.refresh, {}))).status).toBe(401);
  });

  it('answers the forced change: weak, done, then not required', async () => {
    const { token } = await signIn('bruno.lima@example.com');

    const weak = await answer(post(sessionPaths.password, { newPassword: 'curta' }, token));
    expect(weak.status).toBe(passwordWeak.status);
    await expect(weak.json()).resolves.toEqual(passwordWeak.body);

    expect((await answer(post(sessionPaths.password, { newPassword: 'uma frase longa e minha' }, token))).status).toBe(204);

    const again = await answer(post(sessionPaths.password, { newPassword: 'uma frase longa e minha' }, token));
    expect(again.status).toBe(passwordNotRequired.status);
    await expect(again.json()).resolves.toEqual(passwordNotRequired.body);
  });

  it('starts restore-failed with a cookie whose refresh answers 503 until a sign-in replaces it (N2)', async () => {
    resetMockSessions('restore-failed');
    const broken = mockCookie();

    const failed = await answer(post(sessionPaths.refresh, {}));
    expect(failed.status).toBe(unavailable.status);
    expect(mockCookie()).toBe(broken);

    await signIn('ana.souza@example.com');
    expect(mockCookie()).not.toBe(broken);
    expect((await answer(post(sessionPaths.refresh, {}))).status).toBe(200);
  });

  it('never writes document.cookie', async () => {
    const cookieSetter = vi.spyOn(Document.prototype, 'cookie', 'set');

    await signIn('ana.souza@example.com', true);
    await answer(post(sessionPaths.refresh, {}));

    expect(cookieSetter).not.toHaveBeenCalled();
    expect(document.cookie).toBe('');
  });
});
