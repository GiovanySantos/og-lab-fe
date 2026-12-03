import { type JsonBodyType, HttpResponse, http } from 'msw';

import unauthorized from '../../contracts/auth/v1/unauthorized.json';
import createDefault from '../../contracts/session/v1/create.default.json';
import createInvalidCredentials from '../../contracts/session/v1/create.invalid-credentials.json';
import createRemember from '../../contracts/session/v1/create.remember.json';
import forbidden from '../../contracts/session/v1/forbidden.json';
import invalidInput from '../../contracts/session/v1/invalid-input.json';
import logoutDefault from '../../contracts/session/v1/logout.default.json';
import passwordDefault from '../../contracts/session/v1/password.default.json';
import passwordNotRequired from '../../contracts/session/v1/password.not-required.json';
import passwordWeak from '../../contracts/session/v1/password.weak.json';
import rateLimited from '../../contracts/session/v1/rate-limited.json';
import refreshDefault from '../../contracts/session/v1/refresh.default.json';
import refreshNoSession from '../../contracts/session/v1/refresh.no-session.json';
import refreshRemember from '../../contracts/session/v1/refresh.remember.json';
import unavailable from '../../contracts/session/v1/unavailable.json';
import { sessionPaths } from '../features/auth/authClient';
import { newPasswordError } from '../features/auth/passwordRule';
import { hasExactKeys } from '../lib/json';
import { type MockAccount, anaId, brunoId, findMockAccount, findMockAccountByEmail, isMockAdmin } from './mockDirectory';

/**
 * `default`: no cookie at start. `expired`: every refresh and API call answers 401. `remember`
 * and `must-change`: the cookie of Ana's remembered session, or of Bruno's pending change, is
 * already there, so the start restores it. `restore-failed`: a cookie whose refresh answers 503
 * until a sign-in replaces it (N2).
 */
export type SessionScenario = 'default' | 'expired' | 'remember' | 'must-change' | 'restore-failed';

/** The answer to the sign-in; `default` signs in by e-mail. */
export type LoginScenario = 'default' | 'invalid-credentials' | 'invalid-input' | 'rate-limited' | 'forbidden' | 'unavailable';

export interface ContractFixture {
  readonly status: number;
  readonly headers?: Readonly<Record<string, string>>;
  readonly body: JsonBodyType;
}

const sessionScenarios: readonly SessionScenario[] = ['default', 'expired', 'remember', 'must-change', 'restore-failed'];
const loginScenarios: readonly LoginScenario[] = [
  'default',
  'invalid-credentials',
  'invalid-input',
  'rate-limited',
  'forbidden',
  'unavailable',
];

export const loginFailureFixtures: Readonly<Record<Exclude<LoginScenario, 'default'>, ContractFixture>> = {
  'invalid-credentials': createInvalidCredentials,
  'invalid-input': invalidInput,
  'rate-limited': rateLimited,
  forbidden,
  unavailable,
};

interface MockSession {
  readonly personId: string;
  readonly remember: boolean;
  readonly accessToken: string;
  readonly refreshToken: string;
}

/** The cookie as the browser would hold it. The mock never touches `document.cookie`. */
const brokenCookie = 'mock-cookie-that-fails';
let jar: string | null = null;
let currentScenario: SessionScenario = 'default';
let issued = 0;
const byAccessToken = new Map<string, MockSession>();
const byRefreshToken = new Map<string, MockSession>();

function open(personId: string, remember: boolean): MockSession {
  issued += 1;
  // Not JWT-shaped, like the fixtures', so the build scan needs no exception.
  const session: MockSession = {
    personId,
    remember,
    accessToken: `mock-access-${String(issued)}`,
    refreshToken: `mockRefresh${String(issued)}`,
  };

  byAccessToken.set(session.accessToken, session);
  byRefreshToken.set(session.refreshToken, session);
  return session;
}

function end(session: MockSession): void {
  byAccessToken.delete(session.accessToken);
  byRefreshToken.delete(session.refreshToken);
}

/** Forgets every session and sets the cookie of `scenario` (after each test; at dev start). */
export function resetMockSessions(scenario: SessionScenario = 'default'): void {
  byAccessToken.clear();
  byRefreshToken.clear();
  currentScenario = scenario;
  jar = null;
  if (scenario === 'remember') {
    jar = open(anaId, true).refreshToken;
  } else if (scenario === 'must-change') {
    jar = open(brunoId, false).refreshToken;
  } else if (scenario === 'restore-failed') {
    jar = brokenCookie;
  }
}

/** A live session's access token, for tests that start signed in. */
export function issueMockSession(personId: string = anaId): string {
  return open(personId, false).accessToken;
}

/** Ends the session of an access token, as a logout or a deactivation does. */
export function endMockSession(accessToken: string): void {
  const session = byAccessToken.get(accessToken);

  if (session !== undefined) {
    end(session);
  }
}

/** The cookie the mock's browser holds now, for tests (never a real cookie). */
export function mockCookie(): string | null {
  return jar;
}

/** The active account a live access token belongs to, as the backend's access context reads it. */
export function mockAccountOf(token: string | null): MockAccount | null {
  const session = token === null ? undefined : byAccessToken.get(token);
  const account = session === undefined ? undefined : findMockAccount(session.personId);

  return account?.status === 'active' ? account : null;
}

export function isLiveMockAccessToken(token: string): boolean {
  return mockAccountOf(token) !== null;
}

export function bearerToken(request: Request): string | null {
  const match = /^Bearer (\S+)$/.exec(request.headers.get('Authorization') ?? '');
  return match?.[1] ?? null;
}

/** A fixture's status, pinned headers and body; never its `Set-Cookie`, which only a server can set. */
export function fixtureResponse(fixture: ContractFixture) {
  const headers = Object.fromEntries(
    Object.entries(fixture.headers ?? {}).filter(([name]) => name.toLowerCase() !== 'set-cookie'),
  );
  return fixture.status === 204
    ? new HttpResponse(null, { status: 204, headers })
    : HttpResponse.json(fixture.body, { status: fixture.status, headers });
}

interface SessionTemplate {
  readonly body: { readonly session: { readonly expiresIn: number } };
}

/** The template fixture's answer, with this session's token and the account as it is now. */
function sessionAnswer(template: SessionTemplate, session: MockSession, account: MockAccount, expiresIn?: number) {
  return HttpResponse.json(
    {
      session: {
        accessToken: session.accessToken,
        expiresIn: expiresIn ?? template.body.session.expiresIn,
        user: {
          id: account.id,
          email: account.email,
          displayName: account.displayName,
          isAdmin: isMockAdmin(account),
          mustChangePassword: account.mustChangePassword,
        },
      },
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
}

async function readBody(request: Request): Promise<unknown> {
  return request.json().catch(() => null);
}

export interface SessionMockOptions {
  /** Tests only: the access tokens' lifetime in seconds instead of the fixtures' 3600. */
  readonly expiresIn?: number;
}

/**
 * The session routes of `contracts/session/v1/`, with the cookie jar held here. No `delay()`,
 * so tests can run them under fake timers.
 */
export function sessionHandlers(login: LoginScenario = 'default', { expiresIn }: SessionMockOptions = {}) {
  return [
    http.post(sessionPaths.create, async ({ request }) => {
      const body = await readBody(request);

      if (
        !hasExactKeys(body, ['email', 'password', 'remember']) ||
        typeof body['email'] !== 'string' ||
        typeof body['password'] !== 'string' ||
        body['password'] === '' ||
        typeof body['remember'] !== 'boolean'
      ) {
        return fixtureResponse(invalidInput);
      }
      if (login !== 'default') {
        return fixtureResponse(loginFailureFixtures[login]);
      }

      // Any other e-mail signs in as Ana, so development needs no account list.
      const account = findMockAccountByEmail(body['email']) ?? findMockAccount(anaId);

      if (account?.status !== 'active') {
        return fixtureResponse(createInvalidCredentials);
      }

      const replaced = jar === null ? undefined : byRefreshToken.get(jar);

      if (replaced !== undefined) {
        end(replaced);
      }

      const remember = body['remember'];
      const session = open(account.id, remember);
      jar = session.refreshToken;
      return sessionAnswer(remember ? createRemember : createDefault, session, account, expiresIn);
    }),
    http.post(sessionPaths.refresh, () => {
      if (jar === brokenCookie && currentScenario === 'restore-failed') {
        return fixtureResponse(unavailable);
      }

      const session = jar === null ? undefined : byRefreshToken.get(jar);
      const account = session === undefined ? undefined : findMockAccount(session.personId);

      if (currentScenario === 'expired' || session === undefined || account?.status !== 'active') {
        if (session !== undefined) {
          end(session);
        }
        jar = null;
        return fixtureResponse(refreshNoSession);
      }

      end(session);
      const rotated = open(session.personId, session.remember);
      jar = rotated.refreshToken;
      return sessionAnswer(session.remember ? refreshRemember : refreshDefault, rotated, account, expiresIn);
    }),
    http.post(sessionPaths.logout, ({ request }) => {
      const token = bearerToken(request);
      const session =
        (token === null ? undefined : byAccessToken.get(token)) ?? (jar === null ? undefined : byRefreshToken.get(jar));

      if (session !== undefined) {
        end(session);
      }
      jar = null;
      return fixtureResponse(logoutDefault);
    }),
    http.post(sessionPaths.password, async ({ request }) => {
      const token = bearerToken(request);
      const session = token === null ? undefined : byAccessToken.get(token);
      const account = session === undefined ? undefined : findMockAccount(session.personId);

      if (account?.status !== 'active' || currentScenario === 'expired') {
        return HttpResponse.json(unauthorized.body, { status: unauthorized.status, headers: { 'Cache-Control': 'no-store' } });
      }

      const body = await readBody(request);

      if (!hasExactKeys(body, ['newPassword']) || typeof body['newPassword'] !== 'string' || body['newPassword'] === '') {
        return fixtureResponse(invalidInput);
      }
      if (!account.mustChangePassword) {
        return fixtureResponse(passwordNotRequired);
      }
      if (newPasswordError(body['newPassword']) !== undefined || /oglab|og lab/i.test(body['newPassword'])) {
        return fixtureResponse(passwordWeak);
      }
      account.mustChangePassword = false;
      return fixtureResponse(passwordDefault);
    }),
  ];
}

export function readSessionScenario(value: string | null): SessionScenario {
  return sessionScenarios.find((scenario) => scenario === value) ?? 'default';
}

export function readLoginScenario(value: string | null): LoginScenario {
  return loginScenarios.find((scenario) => scenario === value) ?? 'default';
}
