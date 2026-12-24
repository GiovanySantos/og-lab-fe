import { HttpResponse, delay, http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import unauthorized from '../../../contracts/auth/v1/unauthorized.json';
import createDefault from '../../../contracts/session/v1/create.default.json';
import forbidden from '../../../contracts/session/v1/forbidden.json';
import passwordWeak from '../../../contracts/session/v1/password.weak.json';
import captchaFailed from '../../../contracts/session/v1/password-recovery.captcha-failed.json';
import rateLimited from '../../../contracts/session/v1/rate-limited.json';
import refreshNoSession from '../../../contracts/session/v1/refresh.no-session.json';
import unavailable from '../../../contracts/session/v1/unavailable.json';
import { getJson } from '../../lib/http';
import { connectSession } from '../../lib/session';
import codeInvalid from '../../../contracts/second-factor/v1/code-invalid.json';
import codeRequired from '../../../contracts/second-factor/v1/code-required.json';
import verifyDefault from '../../../contracts/second-factor/v1/verify.default.json';
import { brunoId } from '../../mocks/mockDirectory';
import { mockGoodCode, resetMockSecondFactor } from '../../mocks/secondFactorStore';
import { fixtureResponse, mockCookie, mockSessionCodeAt, resetMockSessions, sessionHandlers } from '../../mocks/sessionHandlers';
import { answerRefreshes, bearerOf, failRoute, gate, issueShortLivedTokens, recordRequests } from '../../test/authMocks';
import { server } from '../../test/server';
import { createTestAuthClient } from '../../test/testAuthClient';
import { type AuthChange, captchaFailedError, refreshDelaySeconds, sessionPaths } from './authClient';

const credentials = { email: 'ana.souza@example.com', password: ' senha com espaços ', remember: false };
const ana = createDefault.body.session.user;

function listen(client: ReturnType<typeof createTestAuthClient>) {
  const changes: AuthChange[] = [];
  client.onChange((change) => {
    changes.push(change);
  });
  return changes;
}

async function signedIn() {
  const client = createTestAuthClient();
  const changes = listen(client);
  const result = await client.signIn(credentials);

  if (!result.ok) {
    throw new Error('The mock refused the sign-in');
  }
  const token = await client.getAccessToken();
  return { client, changes, token: token ?? '' };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('createSessionClient: sign-in', () => {
  it('posts the credentials and «Manter conectado» as JSON, with no Bearer, and keeps the session', async () => {
    const requests = recordRequests(sessionPaths.create);
    const client = createTestAuthClient();

    await expect(client.signIn({ ...credentials, remember: true })).resolves.toEqual({ ok: true, user: ana });

    expect(requests).toHaveLength(1);
    for (const request of requests) {
      expect(request.method).toBe('POST');
      expect(new URL(request.url).pathname).toBe('/session');
      expect(request.headers.get('Content-Type')).toBe('application/json');
      expect(request.headers.has('Authorization')).toBe(false);
      expect(request.credentials).toBe('same-origin');
      await expect(request.json()).resolves.toEqual({ ...credentials, remember: true });
    }
    expect(await client.getAccessToken()).toMatch(/^mock-access-/);
    expect(mockCookie()).not.toBeNull();
  });

  it.each([
    ['invalid-credentials', 'invalidCredentials'],
    ['invalid-input', 'invalidInput'],
    ['rate-limited', 'rateLimited'],
    ['forbidden', 'unavailable'],
    ['unavailable', 'unavailable'],
  ] as const)('answers the %s fixture with the %s kind and no session', async (scenario, kind) => {
    server.use(...sessionHandlers(scenario));
    const client = createTestAuthClient();

    await expect(client.signIn(credentials)).resolves.toEqual({ ok: false, failure: { kind } });
    expect(await client.getAccessToken()).toBeNull();
  });

  it.each([
    ['no response', () => HttpResponse.error()],
    ['a 200 that is not JSON', () => HttpResponse.text('<!doctype html>')],
    ['a 200 with an extra key', () => HttpResponse.json({ ...createDefault.body, refreshToken: 'x' })],
  ])('answers unavailable, without rejecting, to %s', async (_case, answer) => {
    server.use(http.post(sessionPaths.create, answer));
    const client = createTestAuthClient();

    await expect(client.signIn(credentials)).resolves.toEqual({ ok: false, failure: { kind: 'unavailable' } });
    expect(await client.getAccessToken()).toBeNull();
  });
});

describe('createSessionClient: refresh', () => {
  it('schedules the refresh at max(expiresIn − 60, 30) seconds', () => {
    expect(refreshDelaySeconds(3600)).toBe(3540);
    expect(refreshDelaySeconds(90)).toBe(30);
    expect(refreshDelaySeconds(60)).toBe(30);
  });

  it('refreshes on its timer, sending an empty JSON body and no Bearer', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    issueShortLivedTokens(90);
    const refreshes = recordRequests(sessionPaths.refresh);
    const { client, token } = await signedIn();

    await vi.advanceTimersByTimeAsync(29_000);
    expect(refreshes).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(1_000);
    await vi.waitFor(() => {
      expect(refreshes).toHaveLength(1);
    });
    for (const request of refreshes) {
      expect(request.headers.has('Authorization')).toBe(false);
      await expect(request.json()).resolves.toEqual({});
    }
    await vi.waitFor(async () => {
      expect(await client.getAccessToken()).not.toBe(token);
    });
  });

  it('refreshes on demand inside the margin, once for parallel callers', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const refreshes = recordRequests(sessionPaths.refresh);
    const { client, token } = await signedIn();

    vi.setSystemTime(Date.now() + 3_541_000);
    const [first, second] = await Promise.all([client.getAccessToken(), client.getAccessToken()]);

    expect(refreshes).toHaveLength(1);
    expect(first).toBe(second);
    expect(first).not.toBe(token);
  });

  it('keeps a valid token through a failed refresh, then throws NetworkError once it expired', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const { client, changes, token } = await signedIn();
    answerRefreshes(unavailable);

    vi.setSystemTime(Date.now() + 3_541_000);
    await expect(client.getAccessToken()).resolves.toBe(token);

    vi.setSystemTime(Date.now() + 60_000);
    await expect(client.getAccessToken()).rejects.toMatchObject({ name: 'NetworkError' });
    expect(changes).toEqual([]);
  });

  it('ends the session once when the refresh answers 401', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const { client, changes } = await signedIn();
    answerRefreshes(refreshNoSession);

    vi.setSystemTime(Date.now() + 3_600_001);

    expect(await client.getAccessToken()).toBeNull();
    expect(await client.getAccessToken()).toBeNull();
    expect(changes).toEqual([{ type: 'sessionEnded' }]);
  });

  it('signs the tab out when a refresh returns another account (M10)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const { client, changes } = await signedIn();
    server.use(
      http.post(sessionPaths.refresh, () =>
        HttpResponse.json({
          session: { ...createDefault.body.session, user: { ...ana, id: '3b9e7d21-5a4f-4e8c-b6d0-2c7f1e9a8b35' } },
        }),
      ),
    );

    vi.setSystemTime(Date.now() + 3_541_000);

    expect(await client.getAccessToken()).toBeNull();
    expect(changes).toEqual([{ type: 'accountSwitched' }]);
  });

  it('tells the UI when a refresh brings a new name or flag of the same person', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const { client, changes } = await signedIn();
    const renamed = { ...ana, displayName: 'Ana Lima' };
    server.use(
      http.post(sessionPaths.refresh, () =>
        HttpResponse.json({ session: { ...createDefault.body.session, accessToken: 'renamed-token', user: renamed } }),
      ),
    );

    vi.setSystemTime(Date.now() + 3_541_000);

    expect(await client.getAccessToken()).toBe('renamed-token');
    expect(changes).toEqual([{ type: 'userChanged', user: renamed }]);
  });

  it('gives up on a refresh with no answer after 10 s, keeping the session', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    const { client, changes } = await signedIn();
    server.use(
      http.post(sessionPaths.refresh, async () => {
        await delay('infinite');
      }),
    );

    vi.setSystemTime(Date.now() + 3_600_001);
    const token = client.getAccessToken().catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(10_000);

    expect(await token).toMatchObject({ name: 'NetworkError' });
    expect(changes).toEqual([]);
  });
});

describe('createSessionClient: restore', () => {
  it('restores the session of a live cookie through the refresh route', async () => {
    resetMockSessions('remember');
    const client = createTestAuthClient();

    await expect(client.restore()).resolves.toEqual({ status: 'signedIn', user: ana });
    expect(await client.getAccessToken()).toMatch(/^mock-access-/);
  });

  it('answers signedOut to a 401', async () => {
    const client = createTestAuthClient();

    await expect(client.restore()).resolves.toEqual({ status: 'signedOut' });
  });

  it.each([
    ['a 403', () => fixtureResponse(forbidden)],
    ['a 429', () => fixtureResponse(rateLimited)],
    ['a 503', () => fixtureResponse(unavailable)],
    ['no response', () => HttpResponse.error()],
    ['an off-contract 200', () => HttpResponse.json({ session: {} })],
  ])('answers failed to %s', async (_case, answer) => {
    answerRefreshes(answer);
    const client = createTestAuthClient();

    await expect(client.restore()).resolves.toEqual({ status: 'failed' });
  });

  it('sends one request for parallel restores, as StrictMode makes (criterion 14)', async () => {
    resetMockSessions('remember');
    const refreshes = recordRequests(sessionPaths.refresh);
    const client = createTestAuthClient();

    const results = await Promise.all([client.restore(), client.restore()]);

    expect(results.map((result) => result.status)).toEqual(['signedIn', 'signedIn']);
    expect(refreshes).toHaveLength(1);
  });
});

describe('createSessionClient: a 401 from the API', () => {
  function protectedRoute() {
    server.use(http.get('/test/protected', () => HttpResponse.json(unauthorized.body, { status: 401 })));
    return () => getJson('/test/protected', (data) => data, new AbortController().signal);
  }

  it('runs one refresh for two parallel 401s of the current token and keeps the session (criterion 14)', async () => {
    const { client, changes, token } = await signedIn();
    connectSession(client);
    const refreshes = recordRequests(sessionPaths.refresh);
    const read = protectedRoute();

    await Promise.allSettled([read(), read()]);

    await vi.waitFor(() => {
      expect(changes).toEqual([{ type: 'sessionRenewed' }]);
    });
    expect(refreshes).toHaveLength(1);
    expect(await client.getAccessToken()).not.toBe(token);
  });

  it('ignores a 401 for a token that is no longer the current one', async () => {
    const { client, changes } = await signedIn();

    client.reportUnauthorized('an-old-token');

    expect(changes).toEqual([]);
  });

  it.each([
    ['a refused refresh', refreshNoSession],
    ['a refresh that fails', unavailable],
  ])('ends the session after %s', async (_case, fixture) => {
    const { client, changes, token } = await signedIn();
    answerRefreshes(fixture);

    client.reportUnauthorized(token);

    await vi.waitFor(() => {
      expect(changes).toEqual([{ type: 'sessionEnded' }]);
    });
    expect(await client.getAccessToken()).toBeNull();
  });

  it('ends the session when the token a 401 renewed gets a 401 too, instead of looping', async () => {
    const { client, changes, token } = await signedIn();

    client.reportUnauthorized(token);
    await vi.waitFor(() => {
      expect(changes).toEqual([{ type: 'sessionRenewed' }]);
    });
    client.reportUnauthorized((await client.getAccessToken()) ?? '');

    expect(changes).toEqual([{ type: 'sessionRenewed' }, { type: 'sessionEnded' }]);
  });

  it('marks a pending password change when the API asks for it', async () => {
    const { client, changes } = await signedIn();

    client.reportPasswordChangeRequired();
    client.reportPasswordChangeRequired();

    expect(changes).toEqual([{ type: 'userChanged', user: { ...ana, mustChangePassword: true } }]);
  });
});

describe('createSessionClient: «Sair»', () => {
  it('ends the session only once the server confirmed, sending the Bearer', async () => {
    const logouts = recordRequests(sessionPaths.logout);
    const { client, token } = await signedIn();

    await expect(client.signOut()).resolves.toBe(true);

    expect(logouts.map(bearerOf)).toEqual([token]);
    expect(await client.getAccessToken()).toBeNull();
    expect(mockCookie()).toBeNull();
  });

  it.each([
    [
      'a 503',
      () => {
        server.use(http.post(sessionPaths.logout, () => fixtureResponse(unavailable)));
      },
    ],
    [
      'no response',
      () => {
        failRoute(sessionPaths.logout);
      },
    ],
  ])('keeps the session when the logout gets %s', async (_case, arrange) => {
    const { client, token } = await signedIn();
    arrange();

    await expect(client.signOut()).resolves.toBe(false);
    expect(await client.getAccessToken()).toBe(token);
  });
});

describe('createSessionClient: the forced password change', () => {
  async function signedInAsBruno() {
    const client = createTestAuthClient();
    const changes = listen(client);
    await client.signIn({ ...credentials, email: 'bruno.lima@example.com' });
    return { client, changes };
  }

  it('sends the new password with the Bearer, then clears the pending change', async () => {
    const requests = recordRequests(sessionPaths.password);
    const { client, changes } = await signedInAsBruno();
    const token = await client.getAccessToken();

    await expect(client.changePassword('Uma frase longa e minha 2!')).resolves.toEqual({ ok: true });

    expect(requests.map(bearerOf)).toEqual([token]);
    await expect(requests[0]?.json()).resolves.toEqual({ newPassword: 'Uma frase longa e minha 2!' });
    expect(changes).toHaveLength(1);
    expect(changes).toMatchObject([{ type: 'userChanged', user: { mustChangePassword: false } }]);
  });

  it.each([
    ['a weak password', () => fixtureResponse(passwordWeak), 'weak'],
    ['a rate limit', () => fixtureResponse(rateLimited), 'rateLimited'],
    ['a 503', () => fixtureResponse(unavailable), 'unavailable'],
    ['no response', () => HttpResponse.error(), 'unavailable'],
    ['a code required (second factor v1)', () => fixtureResponse(codeRequired), 'codeRequired'],
    ['another 403', () => fixtureResponse(forbidden), 'unavailable'],
  ] as const)('answers %s with the %s failure', async (_case, answer, failure) => {
    server.use(http.post(sessionPaths.password, answer));
    const { client, changes } = await signedInAsBruno();

    await expect(client.changePassword('Uma frase longa e minha 2!')).resolves.toEqual({ ok: false, failure });
    expect(changes).toEqual([]);
  });
});

describe('createSessionClient: password recovery', () => {
  it('sends the e-mail and the captcha token, exactly, and reads the 202 as sent', async () => {
    const client = createTestAuthClient();
    const requests = recordRequests(sessionPaths.passwordRecovery);

    await expect(client.requestPasswordRecovery('ana.souza@example.com', 'token-1')).resolves.toEqual({ ok: true });
    await expect(requests[0]?.json()).resolves.toEqual({ email: 'ana.souza@example.com', captchaToken: 'token-1' });
  });

  it.each([
    ['captcha-failed', 'captchaFailed'],
    ['invalid-input', 'invalidInput'],
    ['rate-limited', 'rateLimited'],
    ['forbidden', 'unavailable'],
    ['unavailable', 'unavailable'],
  ] as const)('reads the %s answer as %s', async (recovery, failure) => {
    server.use(...sessionHandlers('default', { recovery }));

    await expect(createTestAuthClient().requestPasswordRecovery('ana.souza@example.com', 'token-1')).resolves.toEqual({
      ok: false,
      failure,
    });
  });

  it('tells the captcha’s 400 apart by the contract’s exact error only', async () => {
    expect(captchaFailedError).toBe(captchaFailed.body.error);
    server.use(
      http.post(sessionPaths.passwordRecovery, () => HttpResponse.json({ error: 'The captcha could not be verified' }, { status: 400 })),
    );

    await expect(createTestAuthClient().requestPasswordRecovery('ana.souza@example.com', 'token-1')).resolves.toEqual({
      ok: false,
      failure: 'invalidInput',
    });
  });

  it('reads no answer at all as unavailable', async () => {
    failRoute(sessionPaths.passwordRecovery);

    await expect(createTestAuthClient().requestPasswordRecovery('ana.souza@example.com', 'token-1')).resolves.toEqual({
      ok: false,
      failure: 'unavailable',
    });
  });
});

describe('createSessionClient: the second factor', () => {
  const celularId = '7a3e9c15-2b4d-4f6a-8c1e-5d9b0a7f3e24';

  async function signedInAsBruno() {
    resetMockSecondFactor('on');
    const client = createTestAuthClient();
    const changes = listen(client);
    await client.signIn({ ...credentials, email: 'bruno.lima@example.com' });
    return { client, changes, token: (await client.getAccessToken()) ?? '' };
  }

  it('adopts the aal2 session of a confirmed code, for the same account', async () => {
    const requests = recordRequests(sessionPaths.secondFactor);
    const { client, changes, token } = await signedInAsBruno();

    await expect(client.confirmSecondFactor(celularId, mockGoodCode)).resolves.toEqual({ ok: true });

    const raised = await client.getAccessToken();
    expect(requests.map(bearerOf)).toEqual([token]);
    await expect(requests[0]?.json()).resolves.toEqual({ factorId: celularId, code: mockGoodCode });
    expect(raised).not.toBe(token);
    expect(mockSessionCodeAt(raised)).toEqual(expect.any(Number));
    expect(changes).toEqual([]);
  });

  it('tells the person when the confirmed session changes their user', async () => {
    const { client, changes } = await signedInAsBruno();
    server.use(
      http.post(sessionPaths.secondFactor, () =>
        HttpResponse.json(
          { session: { ...verifyDefault.body.session, user: { ...verifyDefault.body.session.user, mustChangePassword: false } } },
          { headers: { 'Cache-Control': 'no-store' } },
        ),
      ),
    );

    await expect(client.confirmSecondFactor(celularId, mockGoodCode)).resolves.toEqual({ ok: true });
    expect(changes).toMatchObject([{ type: 'userChanged', user: { id: brunoId, mustChangePassword: false } }]);
  });

  it.each([
    ['a wrong code', () => fixtureResponse(codeInvalid), 'codeInvalid'],
    ['a malformed request', () => HttpResponse.json({ error: 'Invalid session request.' }, { status: 400 }), 'codeInvalid'],
    ['a rate limit', () => fixtureResponse(rateLimited), 'rateLimited'],
    ['a 503', () => fixtureResponse(unavailable), 'unavailable'],
    ['no response', () => HttpResponse.error(), 'unavailable'],
    ['a 200 off the contract', () => HttpResponse.json({ session: {} }), 'unavailable'],
  ] as const)('answers %s with the %s failure', async (_case, answer, failure) => {
    const { client, changes } = await signedInAsBruno();
    server.use(http.post(sessionPaths.secondFactor, answer));

    await expect(client.confirmSecondFactor(celularId, '000000')).resolves.toEqual({ ok: false, failure });
    expect(changes).toEqual([]);
  });

  it('ends the session on a 401', async () => {
    const { client, changes } = await signedInAsBruno();
    server.use(http.post(sessionPaths.secondFactor, () => fixtureResponse(unauthorized)), http.post(sessionPaths.refresh, () => fixtureResponse(refreshNoSession)));

    await expect(client.confirmSecondFactor(celularId, mockGoodCode)).resolves.toEqual({ ok: false, failure: 'unavailable' });
    await vi.waitFor(() => {
      expect(changes).toContainEqual(expect.objectContaining({ type: 'sessionEnded' }));
    });
  });

  it('ends the session when the answer is another account’s', async () => {
    const { client, changes } = await signedInAsBruno();
    server.use(
      http.post(sessionPaths.secondFactor, () =>
        HttpResponse.json({ session: { ...verifyDefault.body.session, user: ana } }, { headers: { 'Cache-Control': 'no-store' } }),
      ),
    );

    await expect(client.confirmSecondFactor(celularId, mockGoodCode)).resolves.toEqual({ ok: false, failure: 'unavailable' });
    expect(changes).toEqual([{ type: 'accountSwitched' }]);
    await expect(client.getAccessToken()).resolves.toBeNull();
  });

  it('answers unavailable with no session, and drops an answer that lands after «Sair»', async () => {
    const signedOut = createTestAuthClient();
    await expect(signedOut.confirmSecondFactor(celularId, mockGoodCode)).resolves.toEqual({ ok: false, failure: 'unavailable' });

    const { client } = await signedInAsBruno();
    const held = gate();
    server.use(
      http.post(sessionPaths.secondFactor, async () => {
        await held.opened;
        return HttpResponse.json(verifyDefault.body, { headers: { 'Cache-Control': 'no-store' } });
      }),
    );
    const pending = client.confirmSecondFactor(celularId, mockGoodCode);
    await client.signOut();
    held.open();

    await expect(pending).resolves.toEqual({ ok: false, failure: 'unavailable' });
    await expect(client.getAccessToken()).resolves.toBeNull();
  });

  it('answers unavailable when the session cannot be refreshed first', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    issueShortLivedTokens(90);
    const { client } = await signedInAsBruno();
    failRoute(sessionPaths.refresh);
    await vi.advanceTimersByTimeAsync(91_000);

    await expect(client.confirmSecondFactor(celularId, mockGoodCode)).resolves.toEqual({ ok: false, failure: 'unavailable' });
  });
});
