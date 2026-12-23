import createDefault from '../../contracts/session/v1/create.default.json';
import createMustChange from '../../contracts/session/v1/create.must-change-password.json';
import { type AuthChange, type AuthClient, type SignedInUser, createSessionClient, sessionPaths } from '../features/auth/authClient';
import { parseSessionBody } from '../features/auth/authContract';
import { sessionRequest } from '../features/auth/sessionRequest';
import { brunoId, findMockAccount } from '../mocks/mockDirectory';
import { endMockSession, issueMockSession } from '../mocks/sessionHandlers';
import { disposeAfterTest } from './disposables';

/** Ana Souza, the student of `create.default.json`. */
export const testUser: SignedInUser = createDefault.body.session.user;

/** Bruno Lima, the admin of `create.must-change-password.json`, after his own password is set. */
export const testAdmin: SignedInUser = { ...createMustChange.body.session.user, mustChangePassword: false };

export type TestPerson = 'student' | 'admin';

/** A session of the mock's, so the academy, live and staff mocks accept its token. */
function openSession(person: TestPerson): { readonly token: string; readonly user: SignedInUser } {
  if (person === 'admin') {
    const bruno = findMockAccount(brunoId);

    if (bruno !== undefined) {
      bruno.mustChangePassword = false;
    }
    return { token: issueMockSession(brunoId), user: testAdmin };
  }
  return { token: issueMockSession(), user: testUser };
}

/**
 * A fake `AuthClient` that keeps the real contract: its token is issued by the session mock,
 * so the other mocks accept it, and a 401 for that token ends the session once.
 */
export function createFakeAuthClient(person: TestPerson | null): AuthClient {
  let session = person === null ? null : openSession(person);
  const listeners = new Set<(change: AuthChange) => void>();

  const emit = (change: AuthChange) => {
    for (const listener of [...listeners]) {
      listener(change);
    }
  };

  return {
    restore: () => Promise.resolve(session === null ? { status: 'signedOut' } : { status: 'signedIn', user: session.user }),
    signIn: () => {
      session = openSession('student');
      return Promise.resolve({ ok: true, user: session.user });
    },
    signOut: () => {
      if (session !== null) {
        endMockSession(session.token);
      }
      session = null;
      return Promise.resolve(true);
    },
    changePassword: () => Promise.resolve({ ok: true }),
    requestPasswordRecovery: () => Promise.resolve({ ok: true }),
    verifyEmailLink: () => {
      session = openSession('student');
      return Promise.resolve({ ok: true, user: { ...session.user, mustChangePassword: true } });
    },
    // Through the session mock, so the code is checked and the new `aal2` token is the mock's.
    confirmSecondFactor: async (factorId, code) => {
      const before = session;

      if (before === null) {
        return { ok: false, failure: 'unavailable' };
      }

      const { status, data } = await sessionRequest(sessionPaths.secondFactor, { factorId, code }, before.token, 5000);
      const body = status === 200 ? parseSessionBody(data) : null;

      if (body === null) {
        return { ok: false, failure: status === 422 ? 'codeInvalid' : 'unavailable' };
      }
      session = { token: body.accessToken, user: before.user };
      return { ok: true };
    },
    getAccessToken: () => Promise.resolve(session?.token ?? null),
    reportUnauthorized: (rejectedToken) => {
      if (rejectedToken !== session?.token) {
        return;
      }
      session = null;
      emit({ type: 'sessionEnded' });
    },
    reportPasswordChangeRequired: () => {
      if (session !== null && !session.user.mustChangePassword) {
        session = { ...session, user: { ...session.user, mustChangePassword: true } };
        emit({ type: 'userChanged', user: session.user });
      }
    },
    onChange: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose: () => undefined,
  };
}

/** The real session client, against the MSW session mock; disposed after each test. */
export function createTestAuthClient(): AuthClient {
  const client = createSessionClient();
  disposeAfterTest(client);
  return client;
}
