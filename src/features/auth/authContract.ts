import { isAuthApiError } from '@supabase/auth-js';

import { isRecord } from '../../lib/json';
import type { AuthFailureKind, SignedInUser } from './authClient';

const invalidInputCodes: readonly string[] = ['validation_failed', 'email_address_invalid'];

/**
 * Status first, then code. Only an HTTP answer (`AuthApiError`) can blame the person's
 * input: a 400 is about the credentials, a 401, 403 or 404 is a configuration fault (wrong
 * key or URL), and anything without an answer (offline, timeout, 5xx, an unreadable body,
 * a 200 without a session) is "unavailable".
 */
export function classifyAuthError(error: unknown): AuthFailureKind {
  if (!isAuthApiError(error)) {
    return 'unavailable';
  }

  const { status, code } = error;

  if (status === 429) {
    return 'rateLimited';
  }
  if ((status === 400 || status === 422) && code !== undefined && invalidInputCodes.includes(code)) {
    return 'invalidInput';
  }
  if (status === 400) {
    return 'invalidCredentials';
  }
  return 'unavailable';
}

/** The signed-in person as the app needs it, or `null` when the answer lacks an id or e-mail. */
export function toSignedInUser(user: unknown): SignedInUser | null {
  if (!isRecord(user)) {
    return null;
  }

  const { id, email } = user;

  if (typeof id !== 'string' || id === '' || typeof email !== 'string' || email === '') {
    return null;
  }
  return { id, email };
}
