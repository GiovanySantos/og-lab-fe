import {
  AuthApiError,
  AuthInvalidTokenResponseError,
  AuthRetryableFetchError,
  AuthUnknownError,
} from '@supabase/auth-js';
import { describe, expect, it } from 'vitest';

import loginDefault from '../../../contracts/auth/v1/login.default.json';
import loginError from '../../../contracts/auth/v1/login.error.json';
import loginInvalidCredentials from '../../../contracts/auth/v1/login.invalid-credentials.json';
import loginInvalidInput from '../../../contracts/auth/v1/login.invalid-input.json';
import loginRateLimited from '../../../contracts/auth/v1/login.rate-limited.json';
import { classifyAuthError, toSignedInUser } from './authContract';

describe('classifyAuthError', () => {
  it.each([
    ['login.invalid-credentials', 400, loginInvalidCredentials.body.code, 'invalidCredentials'],
    ['login.invalid-input', 400, loginInvalidInput.body.code, 'invalidInput'],
    ['login.rate-limited', 429, loginRateLimited.body.code, 'rateLimited'],
    ['a 422 with email_address_invalid', 422, 'email_address_invalid', 'invalidInput'],
    ['a 400 without a readable code', 400, undefined, 'invalidCredentials'],
    ['an unconfirmed e-mail (400)', 400, 'email_not_confirmed', 'invalidCredentials'],
    ['a 422 with another code', 422, 'weak_password', 'unavailable'],
    ['a 401 (wrong key)', 401, undefined, 'unavailable'],
    ['a 403', 403, 'user_banned', 'unavailable'],
    ['a 404 (wrong URL)', 404, undefined, 'unavailable'],
    ['a 409', 409, undefined, 'unavailable'],
    ['a 505 outside the retryable set', 505, undefined, 'unavailable'],
  ] as const)('maps %s to %s', (_case, status, code, kind) => {
    expect(classifyAuthError(new AuthApiError('server text', status, code))).toBe(kind);
  });

  it.each([
    ['no response (status 0)', new AuthRetryableFetchError('fetch failed', 0)],
    ['a retryable 5xx (login.error)', new AuthRetryableFetchError(loginError.body.msg, 500)],
    ['an unreadable body', new AuthUnknownError('bad json', new SyntaxError('x'))],
    ['a 200 without a session', new AuthInvalidTokenResponseError()],
    ['an error that is not from auth-js', new TypeError('boom')],
    ['a thrown string', 'boom'],
  ])('maps %s to unavailable', (_case, error) => {
    expect(classifyAuthError(error)).toBe('unavailable');
  });
});

describe('toSignedInUser', () => {
  it('keeps the id and the e-mail of the login fixture', () => {
    expect(toSignedInUser(loginDefault.body.user)).toEqual({
      id: loginDefault.body.user.id,
      email: 'ana.souza@example.com',
    });
  });

  it.each([
    ['without an e-mail', { id: 'u1' }],
    ['with an empty e-mail', { id: 'u1', email: '' }],
    ['without an id', { email: 'ana.souza@example.com' }],
    ['with a numeric id', { id: 1, email: 'ana.souza@example.com' }],
    ['that is null', null],
  ])('rejects a user %s', (_case, user) => {
    expect(toSignedInUser(user)).toBeNull();
  });
});
