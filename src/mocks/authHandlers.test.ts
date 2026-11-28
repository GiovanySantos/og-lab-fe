import { describe, expect, it } from 'vitest';

import loginUnauthorized from '../../contracts/auth/v1/login.unauthorized.json';
import { mockAuthConfig } from '../features/auth/authConfig';
import { authBase } from '../test/authMocks';
import { isLiveMockAccessToken, issueMockSession } from './mockSessions';

type GotrueCall = readonly [name: string, path: string, body: (refreshToken: string) => unknown];

const calls: readonly GotrueCall[] = [
  ['the password grant', '/token?grant_type=password', () => ({ email: 'ana@example.com', password: 'x' })],
  ['the refresh grant', '/token?grant_type=refresh_token', (token) => ({ refresh_token: token })],
  ['the logout', '/logout?scope=local', () => null],
];

function post(path: string, body: unknown, headers: Readonly<Record<string, string>>) {
  return fetch(`${authBase}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body === null ? null : JSON.stringify(body),
  });
}

describe('authHandlers', () => {
  it.each(calls)(
    'answers %s without the publishable key like the gateway, changing nothing',
    async (_name, path, body) => {
      const tokens = issueMockSession();
      const bearer = { Authorization: `Bearer ${tokens.accessToken}` };

      for (const headers of [bearer, { ...bearer, apikey: 'sb_publishable_other' }]) {
        const response = await post(path, body(tokens.refreshToken), headers);

        expect(response.status).toBe(loginUnauthorized.status);
        await expect(response.json()).resolves.toEqual(loginUnauthorized.body);
      }
      expect(isLiveMockAccessToken(tokens.accessToken)).toBe(true);
    },
  );

  it('revokes the session of a logout that carries the publishable key', async () => {
    const tokens = issueMockSession();

    const response = await post('/logout?scope=local', null, {
      apikey: mockAuthConfig.publishableKey,
      Authorization: `Bearer ${tokens.accessToken}`,
    });

    expect(response.status).toBe(204);
    expect(isLiveMockAccessToken(tokens.accessToken)).toBe(false);
  });
});
