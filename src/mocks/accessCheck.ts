import { HttpResponse } from 'msw';

import coursesError from '../../contracts/academy/v1/courses.error.json';
import passwordChangeRequired from '../../contracts/auth/v1/password-change-required.json';
import unauthorized from '../../contracts/auth/v1/unauthorized.json';
import { bearerToken, fixtureResponse, mockAccountOf } from './sessionHandlers';

/**
 * What the backend's `authenticate` decides for a Bearer, as the mocks need it; `unavailable`
 * when it could not be asked, which refuses the request without ending the session.
 */
export type AccessVerdict = 'allowed' | 'unauthorized' | 'passwordChangeRequired' | 'unavailable';

export type AccessCheck = (token: string) => AccessVerdict | Promise<AccessVerdict>;

/** The session mock's own tokens: a live session of an active account, with no pending change. */
export function mockAccessCheck(token: string): AccessVerdict {
  const account = mockAccountOf(token);

  if (account === null) {
    return 'unauthorized';
  }
  return account.mustChangePassword ? 'passwordChangeRequired' : 'allowed';
}

// The live contract's «Readings chosen» 5: the 401 sends no-store too, though its fixture has no headers.
export function unauthorizedResponse() {
  return HttpResponse.json(unauthorized.body, { status: unauthorized.status, headers: { 'Cache-Control': 'no-store' } });
}

/**
 * The answer that refuses this request before any route work, or `null` to let it through:
 * 401 without a live token (or in the `expired` scenario), 403 `password-change-required.json`
 * while the account must change its password, 503 when the check itself failed.
 */
export async function refuseRequest(request: Request, expired: boolean, check: AccessCheck): Promise<Response | null> {
  const token = bearerToken(request);

  if (expired || token === null) {
    return unauthorizedResponse();
  }

  const verdict = await check(token);

  if (verdict === 'unauthorized') {
    return unauthorizedResponse();
  }
  if (verdict === 'passwordChangeRequired') {
    return fixtureResponse(passwordChangeRequired);
  }
  return verdict === 'unavailable' ? fixtureResponse(coursesError) : null;
}
