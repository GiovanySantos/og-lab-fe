import { getResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import createDefault from '../../contracts/session/v1/create.default.json';
import createInvalidCredentials from '../../contracts/session/v1/create.invalid-credentials.json';
import createMustChange from '../../contracts/session/v1/create.must-change-password.json';
import createRemember from '../../contracts/session/v1/create.remember.json';
import emailLinkInvalid from '../../contracts/session/v1/email-link.invalid.json';
import emailLinkInvite from '../../contracts/session/v1/email-link.invite.json';
import emailLinkRecovery from '../../contracts/session/v1/email-link.recovery.json';
import forbidden from '../../contracts/session/v1/forbidden.json';
import invalidInput from '../../contracts/session/v1/invalid-input.json';
import logoutDefault from '../../contracts/session/v1/logout.default.json';
import passwordNotRequired from '../../contracts/session/v1/password.not-required.json';
import passwordWeak from '../../contracts/session/v1/password.weak.json';
import passwordRecoveryCaptchaFailed from '../../contracts/session/v1/password-recovery.captcha-failed.json';
import passwordRecoveryDefault from '../../contracts/session/v1/password-recovery.default.json';
import rateLimited from '../../contracts/session/v1/rate-limited.json';
import refreshDefault from '../../contracts/session/v1/refresh.default.json';
import refreshNoSession from '../../contracts/session/v1/refresh.no-session.json';
import refreshRemember from '../../contracts/session/v1/refresh.remember.json';
import unavailable from '../../contracts/session/v1/unavailable.json';
import { sessionPaths } from '../features/auth/authClient';
import { parseSessionBody } from '../features/auth/authContract';
import { createAccount } from './adminStore';
import { anaId, findMockAccount } from './mockDirectory';
import { mockMails } from './mockMailbox';
import {
  type EmailLinkScenario,
  type RecoveryScenario,
  isLiveMockAccessToken,
  issueMockSession,
  mockCookie,
  readEmailLinkScenario,
  readRecoveryScenario,
  resetMockSessions,
  sessionHandlers,
} from './sessionHandlers';

function post(path: string, body: unknown, token?: string): Request {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token !== undefined) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return new Request(new URL(path, window.location.origin), { method: 'POST', headers, body: JSON.stringify(body) });
}

async function answer(request: Request, options: Parameters<typeof sessionHandlers>[1] = {}) {
  const response = await getResponse(sessionHandlers('default', options), request);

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

    expect((await answer(post(sessionPaths.password, { newPassword: 'Uma frase longa e minha 2!' }, token))).status).toBe(204);

    const again = await answer(post(sessionPaths.password, { newPassword: 'Uma frase longa e minha 2!' }, token));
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

const anaEmail = 'ana.souza@example.com';
const elisa = { email: 'elisa.prado@example.com', displayName: 'Elisa Prado', roleIds: ['5c8e2f47-1a3b-4d6e-9f80-7b1c2d3e4f50'] };

/** The last e-mail the mock sent: its token and type, as `/definir-senha` reads them. */
function lastLink() {
  const mail = mockMails().at(-1);
  if (mail === undefined) {
    throw new Error('No e-mail was sent');
  }
  return { tokenHash: mail.tokenHash, type: mail.type };
}

/** The token Cloudflare's always-passing test key hands out. */
const captchaToken = 'XXXX.DUMMY.TOKEN.XXXX';

describe('the e-mail routes of the session mock', () => {
  it.each([
    ['an active account', anaEmail, 1],
    ['an e-mail with spaces and capitals', '  Ana.Souza@Example.com ', 1],
    ['an unknown e-mail', 'ninguem@example.com', 0],
    ['an inactive account', 'carla.mendes@example.com', 0],
  ])('answers the same 202 with no body for %s, and sends an e-mail only to an active account', async (_case, email, sent) => {
    const response = await answer(post(sessionPaths.passwordRecovery, { email, captchaToken }));

    expect(response.status).toBe(passwordRecoveryDefault.status);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    await expect(response.text()).resolves.toBe('');
    expect(mockMails().filter(({ type }) => type === 'recovery')).toHaveLength(sent);
  });

  it('resends the invite to an invited person who asks for recovery, then a recovery once a password is set', async () => {
    const outcome = createAccount(elisa.email, elisa.displayName, elisa.roleIds);
    expect(outcome.ok).toBe(true);

    expect((await answer(post(sessionPaths.passwordRecovery, { email: elisa.email, captchaToken }))).status).toBe(202);
    expect(mockMails().map(({ type }) => type)).toEqual(['invite', 'invite']);

    const token = tokenOf(await (await answer(post(sessionPaths.emailLink, lastLink()))).json());
    expect((await answer(post(sessionPaths.password, { newPassword: 'Uma frase longa e minha 2!' }, token))).status).toBe(204);
    await answer(post(sessionPaths.passwordRecovery, { email: elisa.email, captchaToken }));
    expect(mockMails().at(-1)?.type).toBe('recovery');
  });

  it.each([
    ['no e-mail', { captchaToken }],
    ['an empty e-mail', { email: '  ', captchaToken }],
    ['an e-mail of 255 characters', { email: `${'a'.repeat(243)}@example.com`, captchaToken }],
    ['an extra key', { email: anaEmail, captchaToken, remember: true }],
    ['a number', { email: 1, captchaToken }],
    ['no captcha token', { email: anaEmail }],
    ['an empty captcha token', { email: anaEmail, captchaToken: '' }],
    ['a captcha token of 2049 characters', { email: anaEmail, captchaToken: 'a'.repeat(2049) }],
    ['a captcha token that is a number', { email: anaEmail, captchaToken: 1 }],
  ])('refuses a recovery request with %s', async (_case, body) => {
    const response = await answer(post(sessionPaths.passwordRecovery, body));

    expect(response.status).toBe(invalidInput.status);
    expect(mockMails()).toEqual([]);
  });

  it('takes a captcha token of exactly 2048 characters', async () => {
    const response = await answer(post(sessionPaths.passwordRecovery, { email: anaEmail, captchaToken: 'a'.repeat(2048) }));

    expect(response.status).toBe(202);
  });

  it.each([
    ['captcha-failed', passwordRecoveryCaptchaFailed],
    ['rate-limited', rateLimited],
    ['forbidden', forbidden],
    ['unavailable', unavailable],
  ] as const)('answers the %s recovery scenario with its fixture and sends nothing', async (scenario, fixture) => {
    const response = await answer(post(sessionPaths.passwordRecovery, { email: anaEmail, captchaToken }), { recovery: scenario });

    expect(response.status).toBe(fixture.status);
    await expect(response.json()).resolves.toEqual(fixture.body);
    expect(mockMails()).toEqual([]);
  });

  it('turns a recovery link into a session with a pending change, once, ending the other sessions', async () => {
    const before = issueMockSession();
    await answer(post(sessionPaths.passwordRecovery, { email: anaEmail, captchaToken }));
    const link = lastLink();

    const response = await answer(post(sessionPaths.emailLink, link));
    const body: unknown = await response.json();

    expect(response.status).toBe(emailLinkRecovery.status);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(body).toEqual(withToken(emailLinkRecovery, tokenOf(body)));
    expect(isLiveMockAccessToken(before)).toBe(false);
    expect(mockCookie()).toMatch(/^[A-Za-z0-9_-]{8,256}$/);

    const reused = await answer(post(sessionPaths.emailLink, link));
    expect(reused.status).toBe(emailLinkInvalid.status);
    await expect(reused.json()).resolves.toEqual(emailLinkInvalid.body);
  });

  it('lets the invited person set a password, then ends their other sessions', async () => {
    issueMockSession(); // Somebody else's session stays.
    const outcome = createAccount(elisa.email, elisa.displayName, elisa.roleIds);
    const created = outcome.ok ? outcome.value.account.id : 'missing';
    const response = await answer(post(sessionPaths.emailLink, lastLink()));
    const body: unknown = await response.json();
    const token = tokenOf(body);

    expect(body).toEqual(
      withToken({ body: { session: { ...emailLinkInvite.body.session, user: { ...emailLinkInvite.body.session.user, id: created } } } }, token),
    );

    const second = issueMockSession(created);
    expect((await answer(post(sessionPaths.password, { newPassword: 'Uma frase longa e minha 2!' }, token))).status).toBe(204);
    expect(findMockAccount(created)?.mustChangePassword).toBe(false);
    expect(isLiveMockAccessToken(token)).toBe(true);
    expect(isLiveMockAccessToken(second)).toBe(false);
  });

  it.each([
    ['an unknown token', { tokenHash: 'f'.repeat(56), type: 'recovery' }],
    ['the other type', null],
  ])('answers %s with the one generic 401, keeping the cookie', async (_case, link) => {
    await answer(post(sessionPaths.passwordRecovery, { email: anaEmail, captchaToken }));
    const sent = lastLink();
    const cookie = mockCookie();

    const response = await answer(post(sessionPaths.emailLink, link ?? { ...sent, type: 'invite' }));

    expect(response.status).toBe(emailLinkInvalid.status);
    await expect(response.json()).resolves.toEqual(emailLinkInvalid.body);
    expect(mockCookie()).toBe(cookie);
  });

  it('answers a link of an account deactivated since with the same 401', async () => {
    await answer(post(sessionPaths.passwordRecovery, { email: anaEmail, captchaToken }));
    const account = findMockAccount(anaId);
    if (account !== undefined) {
      account.status = 'inactive';
    }

    expect((await answer(post(sessionPaths.emailLink, lastLink()))).status).toBe(emailLinkInvalid.status);
  });

  it.each([
    ['no type', { tokenHash: 'abc' }],
    ['another type', { tokenHash: 'abc', type: 'signup' }],
    ['an empty token', { tokenHash: '', type: 'invite' }],
    ['a token with a space', { tokenHash: 'a b', type: 'invite' }],
    ['a token of 257 characters', { tokenHash: 'a'.repeat(257), type: 'invite' }],
    ['an extra key', { tokenHash: 'abc', type: 'invite', email: anaEmail }],
  ])('refuses a link body with %s as invalid input', async (_case, body) => {
    expect((await answer(post(sessionPaths.emailLink, body))).status).toBe(invalidInput.status);
  });

  it.each([
    ['invalid', emailLinkInvalid],
    ['rate-limited', rateLimited],
    ['forbidden', forbidden],
    ['unavailable', unavailable],
  ] as const)('answers the %s link scenario with its fixture', async (scenario, fixture) => {
    const response = await answer(post(sessionPaths.emailLink, { tokenHash: 'abc', type: 'invite' }), { emailLink: scenario });

    expect(response.status).toBe(fixture.status);
    await expect(response.json()).resolves.toEqual(fixture.body);
  });

  it('reads the scenarios from the address, defaulting to default', () => {
    expect(readRecoveryScenario('rate-limited')).toBe<RecoveryScenario>('rate-limited');
    expect(readRecoveryScenario('nonsense')).toBe<RecoveryScenario>('default');
    expect(readEmailLinkScenario('invalid')).toBe<EmailLinkScenario>('invalid');
    expect(readEmailLinkScenario(null)).toBe<EmailLinkScenario>('default');
  });
});
