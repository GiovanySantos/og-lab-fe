import loginDefault from '../../contracts/auth/v1/login.default.json';
import {
  type AuthChange,
  type AuthClient,
  type SignedInUser,
  createSupabaseAuthClient,
} from '../features/auth/authClient';
import { mockAuthConfig } from '../features/auth/authConfig';
import { issueMockSession, revokeMockSession } from '../mocks/mockSessions';
import { disposeAfterTest } from './disposables';

/** The person of `login.default.json`. */
export const testUser: SignedInUser = {
  id: loginDefault.body.user.id,
  email: loginDefault.body.user.email,
};

/**
 * A fake `AuthClient` that keeps the real contract: its token is issued by the auth mock's
 * registry, so the academy mock accepts it, and a 401 for that token ends the session once.
 */
export function createFakeAuthClient(signedIn: boolean): AuthClient {
  let token: string | null = signedIn ? issueMockSession().accessToken : null;
  const listeners = new Set<(change: AuthChange) => void>();

  return {
    restore: () => Promise.resolve(token === null ? null : testUser),
    signIn: () => {
      token = issueMockSession().accessToken;
      return Promise.resolve({ ok: true, user: testUser });
    },
    signOut: () => {
      if (token !== null) {
        revokeMockSession(token);
      }
      token = null;
      return Promise.resolve();
    },
    getAccessToken: () => Promise.resolve(token),
    reportUnauthorized: (rejectedToken) => {
      if (rejectedToken !== token) {
        return;
      }
      token = null;
      for (const listener of listeners) {
        listener({ type: 'sessionEnded' });
      }
    },
    onChange: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose: () => Promise.resolve(),
  };
}

/** The real adapter over auth-js, against the MSW auth mock; disposed after each test. */
export function createTestAuthClient(): AuthClient {
  const client = createSupabaseAuthClient(mockAuthConfig);
  disposeAfterTest(client);
  return client;
}
