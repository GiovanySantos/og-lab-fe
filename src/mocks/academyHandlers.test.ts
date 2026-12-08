import { getResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import passwordChangeRequired from '../../contracts/auth/v1/password-change-required.json';
import unauthorized from '../../contracts/auth/v1/unauthorized.json';
import { academyPaths } from '../features/academia/api/academyQueries';
import { academyHandlers } from './academyHandlers';
import { brunoId, findMockAccount } from './mockDirectory';
import { issueMockSession } from './sessionHandlers';

function request(path: string, token: string | null): Request {
  return new Request(new URL(path, window.location.origin), {
    headers: token === null ? {} : { Authorization: `Bearer ${token}` },
  });
}

async function answer(sent: Request) {
  const response = await getResponse(academyHandlers({ courses: 'default', liveClasses: 'default' }), sent);

  if (response === undefined) {
    throw new Error(`No handler answered ${sent.method} ${sent.url}`);
  }
  return response;
}

describe('academy contract v1: a pending password change (readings chosen 1)', () => {
  it('reuses the auth fixture, a 403 that no cache keeps', () => {
    expect(passwordChangeRequired.status).toBe(403);
    expect(passwordChangeRequired.headers['Cache-Control']).toBe('no-store');
  });

  it.each(Object.values(academyPaths))('answers %s with 401 first, then 403 password-change-required, then data', async (path) => {
    const pending = issueMockSession(brunoId);

    expect((await answer(request(path, null))).status).toBe(unauthorized.status);

    const refused = await answer(request(path, pending));
    expect(refused.status).toBe(passwordChangeRequired.status);
    expect(refused.headers.get('Cache-Control')).toBe('no-store');
    await expect(refused.json()).resolves.toEqual(passwordChangeRequired.body);

    const bruno = findMockAccount(brunoId);
    if (bruno !== undefined) {
      bruno.mustChangePassword = false;
    }
    expect((await answer(request(path, issueMockSession(brunoId)))).status).toBe(200);
  });
});
