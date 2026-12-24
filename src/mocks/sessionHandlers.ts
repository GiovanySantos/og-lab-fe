import { type JsonBodyType, HttpResponse, http } from 'msw';

import unauthorized from '../../contracts/auth/v1/unauthorized.json';
import createDefault from '../../contracts/session/v1/create.default.json';
import createInvalidCredentials from '../../contracts/session/v1/create.invalid-credentials.json';
import createRemember from '../../contracts/session/v1/create.remember.json';
import emailLinkInvalid from '../../contracts/session/v1/email-link.invalid.json';
import emailLinkInvite from '../../contracts/session/v1/email-link.invite.json';
import emailLinkRecovery from '../../contracts/session/v1/email-link.recovery.json';
import forbidden from '../../contracts/session/v1/forbidden.json';
import invalidInput from '../../contracts/session/v1/invalid-input.json';
import logoutDefault from '../../contracts/session/v1/logout.default.json';
import passwordDefault from '../../contracts/session/v1/password.default.json';
import passwordNotRequired from '../../contracts/session/v1/password.not-required.json';
import passwordWeak from '../../contracts/session/v1/password.weak.json';
import passwordRecoveryCaptchaFailed from '../../contracts/session/v1/password-recovery.captcha-failed.json';
import passwordRecoveryDefault from '../../contracts/session/v1/password-recovery.default.json';
import rateLimited from '../../contracts/session/v1/rate-limited.json';
import refreshDefault from '../../contracts/session/v1/refresh.default.json';
import refreshNoSession from '../../contracts/session/v1/refresh.no-session.json';
import refreshRemember from '../../contracts/session/v1/refresh.remember.json';
import unavailable from '../../contracts/session/v1/unavailable.json';
import codeInvalid from '../../contracts/second-factor/v1/code-invalid.json';
import codeRequired from '../../contracts/second-factor/v1/code-required.json';
import verifyDefault from '../../contracts/second-factor/v1/verify.default.json';
import verifyRemember from '../../contracts/second-factor/v1/verify.remember.json';
import { sessionPaths } from '../features/auth/authClient';
import { newPasswordError } from '../features/auth/passwordRule';
import { hasExactKeys } from '../lib/json';
import { type MockAccount, anaId, brunoId, findMockAccount, findMockAccountByEmail, isMockAdmin } from './mockDirectory';
import { type MockLinkType, consumeMockLink, sendMockLink } from './mockMailbox';
import { confirmMockCode, mockDevicesOf } from './secondFactorStore';

/**
 * `default`: no cookie at start. `expired`: every refresh and API call answers 401. `remember`
 * and `must-change`: the cookie of Ana's remembered session, or of Bruno's pending change, is
 * already there, so the start restores it. `admin`: the cookie of Bruno's remembered session,
 * his own password already set, so the start lands an admin on the app. `restore-failed`: a
 * cookie whose refresh answers 503 until a sign-in replaces it (N2).
 */
export type SessionScenario = 'default' | 'expired' | 'remember' | 'must-change' | 'admin' | 'restore-failed';

/** The answer to the sign-in; `default` signs in by e-mail. */
export type LoginScenario = 'default' | 'invalid-credentials' | 'invalid-input' | 'rate-limited' | 'forbidden' | 'unavailable';

/**
 * The answer to «Esqueci minha senha»; `default` sends the e-mail when the account can use it,
 * `captcha-failed` answers as og-lab-be does when Turnstile refuses the token.
 */
export type RecoveryScenario = 'default' | 'captcha-failed' | 'invalid-input' | 'rate-limited' | 'forbidden' | 'unavailable';

/** The answer to an e-mailed link; `default` checks the token the mock mailbox issued. */
export type EmailLinkScenario = 'default' | 'invalid' | 'rate-limited' | 'forbidden' | 'unavailable';

export interface ContractFixture {
  readonly status: number;
  readonly headers?: Readonly<Record<string, string>>;
  readonly body: JsonBodyType;
}

const sessionScenarios: readonly SessionScenario[] = ['default', 'expired', 'remember', 'must-change', 'admin', 'restore-failed'];
const loginScenarios: readonly LoginScenario[] = [
  'default',
  'invalid-credentials',
  'invalid-input',
  'rate-limited',
  'forbidden',
  'unavailable',
];

const recoveryScenarios: readonly RecoveryScenario[] = [
  'default',
  'captcha-failed',
  'invalid-input',
  'rate-limited',
  'forbidden',
  'unavailable',
];
const emailLinkScenarios: readonly EmailLinkScenario[] = ['default', 'invalid', 'rate-limited', 'forbidden', 'unavailable'];

const recoveryFailureFixtures: Readonly<Record<Exclude<RecoveryScenario, 'default'>, ContractFixture>> = {
  'captcha-failed': passwordRecoveryCaptchaFailed,
  'invalid-input': invalidInput,
  'rate-limited': rateLimited,
  forbidden,
  unavailable,
};

const emailLinkFailureFixtures: Readonly<Record<Exclude<EmailLinkScenario, 'default'>, ContractFixture>> = {
  invalid: emailLinkInvalid,
  'rate-limited': rateLimited,
  forbidden,
  unavailable,
};

const linkTypes: readonly MockLinkType[] = ['invite', 'recovery'];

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
  /** When this session confirmed a code (`aal2`), or `null` (`aal1`); a refresh keeps it. */
  readonly aal2At: number | null;
}

/** The cookie as the browser would hold it. The mock never touches `document.cookie`. */
const brokenCookie = 'mock-cookie-that-fails';
let jar: string | null = null;
let currentScenario: SessionScenario = 'default';
let issued = 0;
const byAccessToken = new Map<string, MockSession>();
const byRefreshToken = new Map<string, MockSession>();

function open(personId: string, remember: boolean, aal2At: number | null = null): MockSession {
  issued += 1;
  // Not JWT-shaped, like the fixtures', so the build scan needs no exception.
  const session: MockSession = {
    personId,
    remember,
    accessToken: `mock-access-${String(issued)}`,
    refreshToken: `mockRefresh${String(issued)}`,
    aal2At,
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
  } else if (scenario === 'admin') {
    const bruno = findMockAccount(brunoId);

    if (bruno !== undefined) {
      bruno.mustChangePassword = false;
    }
    jar = open(brunoId, true).refreshToken;
  } else if (scenario === 'restore-failed') {
    jar = brokenCookie;
  }
}

/** A live session's access token, for tests that start signed in. */
export function issueMockSession(personId: string = anaId, codeAt: number | null = null): string {
  return open(personId, false, codeAt).accessToken;
}

/** Ends the session of an access token, as a logout or a deactivation does. */
export function endMockSession(accessToken: string): void {
  const session = byAccessToken.get(accessToken);

  if (session !== undefined) {
    end(session);
  }
}

/**
 * Ends every session of the account except the one of `keepAccessToken`, as a reset, a
 * verified recovery link or a new password does.
 */
export function endMockSessionsOf(personId: string, keepAccessToken: string | null = null): void {
  for (const session of [...byAccessToken.values()]) {
    if (session.personId === personId && session.accessToken !== keepAccessToken) {
      end(session);
    }
  }
}

/** When the session of `token` confirmed a code, `null` at `aal1`, `undefined` for no session. */
export function mockSessionCodeAt(token: string | null): number | null | undefined {
  return token === null ? undefined : byAccessToken.get(token)?.aal2At;
}

/** An account with a device whose session has not confirmed a code (second factor v1). */
export function mockCodeRequired(token: string | null, personId: string): boolean {
  return mockDevicesOf(personId).length > 0 && mockSessionCodeAt(token) === null;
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
  // A 202 or a 204 sends no content (session v1, «Format»).
  return fixture.body === null
    ? new HttpResponse(null, { status: fixture.status, headers })
    : HttpResponse.json(fixture.body, { status: fixture.status, headers });
}

/** A 204 fixture written without a `body` key (profile and home v1): its status and pinned headers. */
export function noContentResponse(fixture: { readonly status: number; readonly headers: Readonly<Record<string, string>> }) {
  return new HttpResponse(null, { status: fixture.status, headers: fixture.headers });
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
  readonly recovery?: RecoveryScenario;
  readonly emailLink?: EmailLinkScenario;
}

/** The session v1 e-mail rule: a string, not empty and at most 254 characters once trimmed. */
function isRecoveryEmail(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '' && value.trim().length <= 254;
}

/** The session v1 captcha token: a string of 1 to 2048 characters. */
function isCaptchaToken(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 1 && value.length <= 2048;
}

function isLinkType(value: unknown): value is MockLinkType {
  return linkTypes.some((type) => type === value);
}

/**
 * The session routes of `contracts/session/v1/`, with the cookie jar held here. No `delay()`,
 * so tests can run them under fake timers.
 */
export function sessionHandlers(
  login: LoginScenario = 'default',
  { expiresIn, recovery = 'default', emailLink = 'default' }: SessionMockOptions = {},
) {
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
      const rotated = open(session.personId, session.remember, session.aal2At);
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
      if (mockCodeRequired(token, account.id)) {
        return fixtureResponse(codeRequired);
      }
      if (newPasswordError(body['newPassword']) !== undefined || /oglab|og lab/i.test(body['newPassword'])) {
        return fixtureResponse(passwordWeak);
      }
      account.mustChangePassword = false;
      account.passwordSet = true;
      endMockSessionsOf(account.id, token);
      return fixtureResponse(passwordDefault);
    }),
    http.post(sessionPaths.secondFactor, async ({ request }) => {
      const token = bearerToken(request);
      const session = token === null ? undefined : byAccessToken.get(token);
      const account = session === undefined ? undefined : findMockAccount(session.personId);

      if (session === undefined || account?.status !== 'active' || currentScenario === 'expired') {
        return HttpResponse.json(unauthorized.body, { status: unauthorized.status, headers: { 'Cache-Control': 'no-store' } });
      }

      const body = await readBody(request);

      if (
        !hasExactKeys(body, ['factorId', 'code']) ||
        typeof body['factorId'] !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(body['factorId']) ||
        typeof body['code'] !== 'string' ||
        !/^[0-9]{6}$/.test(body['code'])
      ) {
        return fixtureResponse(invalidInput);
      }
      if (!confirmMockCode(account.id, body['factorId'], body['code'])) {
        return fixtureResponse(codeInvalid);
      }

      end(session);
      const raised = open(account.id, session.remember, Date.now());
      jar = raised.refreshToken;
      return sessionAnswer(session.remember ? verifyRemember : verifyDefault, raised, account, expiresIn);
    }),
    http.post(sessionPaths.passwordRecovery, async ({ request }) => {
      const body = await readBody(request);

      if (
        !hasExactKeys(body, ['email', 'captchaToken']) ||
        !isRecoveryEmail(body['email']) ||
        !isCaptchaToken(body['captchaToken'])
      ) {
        return fixtureResponse(invalidInput);
      }
      if (recovery !== 'default') {
        return fixtureResponse(recoveryFailureFixtures[recovery]);
      }

      const account = findMockAccountByEmail(body['email']);

      // The same 202 whether or not an e-mail goes out (readings chosen 9).
      if (account?.status === 'active') {
        // An invite never used is sent again (readings chosen 12).
        sendMockLink(account, account.passwordSet ? 'recovery' : 'invite');
      }
      return fixtureResponse(passwordRecoveryDefault);
    }),
    http.post(sessionPaths.emailLink, async ({ request }) => {
      const body = await readBody(request);

      if (
        !hasExactKeys(body, ['tokenHash', 'type']) ||
        typeof body['tokenHash'] !== 'string' ||
        !/^[A-Za-z0-9_-]{1,256}$/.test(body['tokenHash']) ||
        !isLinkType(body['type'])
      ) {
        return fixtureResponse(invalidInput);
      }
      if (emailLink !== 'default') {
        return fixtureResponse(emailLinkFailureFixtures[emailLink]);
      }

      const type = body['type'];
      const accountId = consumeMockLink(body['tokenHash'], type);
      const account = accountId === null ? undefined : findMockAccount(accountId);

      if (account?.status !== 'active') {
        return fixtureResponse(emailLinkInvalid);
      }

      account.mustChangePassword = true;
      if (type === 'recovery') {
        endMockSessionsOf(account.id);
      }

      const replaced = jar === null ? undefined : byRefreshToken.get(jar);

      if (replaced !== undefined) {
        end(replaced);
      }

      const session = open(account.id, false);
      jar = session.refreshToken;
      return sessionAnswer(type === 'invite' ? emailLinkInvite : emailLinkRecovery, session, account, expiresIn);
    }),
  ];
}

export function readSessionScenario(value: string | null): SessionScenario {
  return sessionScenarios.find((scenario) => scenario === value) ?? 'default';
}

export function readLoginScenario(value: string | null): LoginScenario {
  return loginScenarios.find((scenario) => scenario === value) ?? 'default';
}

export function readRecoveryScenario(value: string | null): RecoveryScenario {
  return recoveryScenarios.find((scenario) => scenario === value) ?? 'default';
}

export function readEmailLinkScenario(value: string | null): EmailLinkScenario {
  return emailLinkScenarios.find((scenario) => scenario === value) ?? 'default';
}
