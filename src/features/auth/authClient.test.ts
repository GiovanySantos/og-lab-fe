import { GoTrueClient, type GoTrueClientOptions } from '@supabase/auth-js';
import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import loginDefault from '../../../contracts/auth/v1/login.default.json';
import refreshRejected from '../../../contracts/auth/v1/refresh.rejected.json';
import unauthorized from '../../../contracts/auth/v1/unauthorized.json';
import { getJson } from '../../lib/http';
import { connectSession } from '../../lib/session';
import { authHandlers, gotrueResponse, sessionResponse } from '../../mocks/authHandlers';
import { isLiveMockAccessToken, issueMockSession } from '../../mocks/mockSessions';
import {
  authBase,
  bearerOf,
  failRefreshes,
  gate,
  grantType,
  recordRequests,
  trackSignIns,
} from '../../test/authMocks';
import { disposeAfterTest } from '../../test/disposables';
import { server } from '../../test/server';
import { createTestAuthClient } from '../../test/testAuthClient';
import { authClientOptions, createSupabaseAuthClient, fetchWithTimeout } from './authClient';
import { mockAuthConfig, readDevAuthSource } from './authConfig';

const { constructedOptions } = vi.hoisted(() => {
  const options: GoTrueClientOptions[] = [];
  return { constructedOptions: options };
});

// Records the options of every GoTrueClient the adapter creates; behaviour is unchanged.
vi.mock('@supabase/auth-js', async (importOriginal) => {
  const original = await importOriginal<typeof import('@supabase/auth-js')>();

  class RecordingGoTrueClient extends original.GoTrueClient {
    constructor(options: GoTrueClientOptions) {
      constructedOptions.push(options);
      super(options);
    }
  }
  return { ...original, GoTrueClient: RecordingGoTrueClient };
});

const credentials = { email: 'ana.souza@example.com', password: ' senha com espaços ' };
const unavailable = { ok: false, failure: { kind: 'unavailable' } };

function spyOnBrowserStorage() {
  const channelNames: string[] = [];
  vi.stubGlobal(
    'BroadcastChannel',
    class CountingBroadcastChannel extends EventTarget {
      constructor(name: string) {
        super();
        channelNames.push(name);
      }
      postMessage() {
        return undefined;
      }
      close() {
        return undefined;
      }
    },
  );
  return {
    setItem: vi.spyOn(Storage.prototype, 'setItem'),
    cookieSetter: vi.spyOn(Document.prototype, 'cookie', 'set'),
    channelNames,
  };
}

function expectNothingStored() {
  expect(localStorage.length).toBe(0);
  expect(sessionStorage.length).toBe(0);
  expect(document.cookie).toBe('');
}

beforeEach(() => {
  constructedOptions.length = 0;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('createSupabaseAuthClient: options and requests', () => {
  it('creates one GoTrueClient per session, with the fixed options and a storage key of its own', async () => {
    const client = createTestAuthClient();

    await client.signIn(credentials);
    await client.signOut();
    await client.signIn(credentials);

    expect(authClientOptions).toEqual({
      persistSession: false,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      debug: false,
      skipAutoInitialize: true,
    });
    expect(constructedOptions).toHaveLength(2);
    for (const options of constructedOptions) {
      expect(options).toMatchObject(authClientOptions);
      expect(options.url).toBe(`${mockAuthConfig.url}/auth/v1`);
      expect(options.headers).toEqual({ apikey: mockAuthConfig.publishableKey });
      expect(options.storageKey).toMatch(/^oglab-auth-\d+$/);
      expect(options.storage).toBeDefined();
      expect(options.fetch).toBeTypeOf('function');
    }
    expect(new Set(constructedOptions.map((options) => options.storageKey)).size).toBe(2);
  });

  it('sends the password grant with the publishable key as apikey and no Authorization header', async () => {
    const tokenRequests = recordRequests('/token');
    const client = createTestAuthClient();

    await expect(client.signIn(credentials)).resolves.toMatchObject({
      ok: true,
      user: { id: loginDefault.body.user.id, email: loginDefault.body.user.email },
    });

    expect(tokenRequests).toHaveLength(1);
    for (const request of tokenRequests) {
      const url = new URL(request.url);
      expect(`${url.origin}${url.pathname}`).toBe(`${authBase}/token`);
      expect(grantType(request)).toBe('password');
      expect(request.headers.get('apikey')).toBe(mockAuthConfig.publishableKey);
      expect(request.headers.has('Authorization')).toBe(false);
      await expect(request.json()).resolves.toMatchObject(credentials);
    }
  });

  it.each([
    ['invalid-credentials', 'invalidCredentials'],
    ['invalid-input', 'invalidInput'],
    ['rate-limited', 'rateLimited'],
    ['unauthorized', 'unavailable'],
    ['not-found', 'unavailable'],
    ['error', 'unavailable'],
  ] as const)('answers the %s fixture with the %s kind', async (scenario, kind) => {
    server.use(...authHandlers(mockAuthConfig, { login: scenario }));
    const client = createTestAuthClient();

    await expect(client.signIn(credentials)).resolves.toEqual({ ok: false, failure: { kind } });
    expect(await client.getAccessToken()).toBeNull();
  });

  it('reads a 400 whose code cannot be trusted (no API version header) as wrong credentials', async () => {
    server.use(
      http.post(`${authBase}/token`, () =>
        HttpResponse.json({ code: 'validation_failed', msg: 'missing email' }, { status: 400 }),
      ),
    );
    const client = createTestAuthClient();

    await expect(client.signIn(credentials)).resolves.toEqual({
      ok: false,
      failure: { kind: 'invalidCredentials' },
    });
  });

  it('signs a 200 without a usable user out again and answers unavailable', async () => {
    const tokens = issueMockSession();
    const logouts = recordRequests('/logout');
    server.use(
      http.post(`${authBase}/token`, () =>
        sessionResponse(tokens, 3600, {
          ...loginDefault.body,
          user: { ...loginDefault.body.user, email: '' },
        }),
      ),
    );
    const client = createTestAuthClient();

    await expect(client.signIn(credentials)).resolves.toEqual(unavailable);
    expect(await client.getAccessToken()).toBeNull();
    await vi.waitFor(() => {
      expect(logouts.map(bearerOf)).toEqual([tokens.accessToken]);
    });
    expect(isLiveMockAccessToken(tokens.accessToken)).toBe(false);
  });

  it('answers unavailable, without rejecting, to a 200 that is not JSON', async () => {
    server.use(http.post(`${authBase}/token`, () => HttpResponse.text('<!doctype html>')));
    const client = createTestAuthClient();

    await expect(client.signIn(credentials)).resolves.toEqual(unavailable);
  });
});

describe('createSupabaseAuthClient: storage', () => {
  it('writes nothing to browser storage through sign-in, refresh and sign-out', async () => {
    const spies = spyOnBrowserStorage();
    const issued = trackSignIns([60]);
    const tokenRequests = recordRequests('/token');
    const client = createTestAuthClient();

    expect((await client.signIn(credentials)).ok).toBe(true);
    expectNothingStored();

    // 60 s is inside the 90 s margin, so this read goes through the refresh grant.
    const refreshed = await client.getAccessToken();
    expect(tokenRequests.map(grantType)).toEqual(['password', 'refresh_token']);
    expect(refreshed).not.toBe(issued[0]);
    expectNothingStored();

    await client.signOut();
    expect(await client.getAccessToken()).toBeNull();
    expectNothingStored();

    expect(spies.setItem).not.toHaveBeenCalled();
    expect(spies.cookieSetter).not.toHaveBeenCalled();
    expect(spies.channelNames).toEqual([]);
  });

  it('writes nothing either with the DEV config of the local Supabase', async () => {
    const spies = spyOnBrowserStorage();
    const { config } = readDevAuthSource({
      VITE_SUPABASE_URL: 'http://127.0.0.1:54321',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_local_test',
    });
    const grants: (string | null)[] = [];
    server.use(
      http.post(`${config.url}/auth/v1/token`, ({ request }) => {
        grants.push(grantType(request));
      }),
      ...authHandlers(config, { login: 'default', expiresIn: 60 }),
    );
    const client = createSupabaseAuthClient(config);
    disposeAfterTest(client);

    expect((await client.signIn(credentials)).ok).toBe(true);
    expect(await client.getAccessToken()).not.toBeNull();
    await client.signOut();

    expect(constructedOptions.map((options) => options.url)).toEqual(['http://127.0.0.1:54321/auth/v1']);
    expect(grants).toEqual(['password', 'refresh_token']);
    expectNothingStored();
    expect(spies.setItem).not.toHaveBeenCalled();
    expect(spies.cookieSetter).not.toHaveBeenCalled();
    expect(spies.channelNames).toEqual([]);
  });

  it('negative control: a GoTrueClient that persists its session trips the same spies', async () => {
    const spies = spyOnBrowserStorage();
    const auth = new GoTrueClient({
      url: authBase,
      headers: { apikey: mockAuthConfig.publishableKey },
      storageKey: 'oglab-negative-control',
      persistSession: true,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    });

    await auth.initialize();
    await auth.signInWithPassword(credentials);

    expect(spies.setItem).toHaveBeenCalled();
    expect(localStorage.length).toBeGreaterThan(0);
    expect(spies.channelNames).toEqual(['oglab-negative-control']);
    await auth.dispose();
  });
});

describe('createSupabaseAuthClient: session end', () => {
  it('ends the session once when a refresh is rejected after the token expired', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    trackSignIns([60]);
    const client = createTestAuthClient();
    const ended = vi.fn();
    client.onChange(ended);
    await client.signIn(credentials);
    failRefreshes(() => gotrueResponse(refreshRejected));

    vi.setSystemTime(Date.now() + 61_000);

    expect(await client.getAccessToken()).toBeNull();
    expect(await client.getAccessToken()).toBeNull();
    expect(ended).toHaveBeenCalledOnce();
  });

  it('ends the session when the token expires while auth-js caches a rejected proactive refresh', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const issued = trackSignIns([30]);
    const client = createTestAuthClient();
    const ended = vi.fn();
    client.onChange(ended);
    await client.signIn(credentials);
    failRefreshes(() => gotrueResponse(refreshRejected));
    const refreshes = recordRequests('/token');

    // Proactive: the token is still valid, so auth-js keeps it and caches the failure for 60 s.
    expect(await client.getAccessToken()).toBe(issued[0]);
    expect(ended).not.toHaveBeenCalled();

    // Expired inside the cooldown: no new request and no SIGNED_OUT, only a missing session.
    vi.setSystemTime(Date.now() + 31_000);

    expect(await client.getAccessToken()).toBeNull();
    expect(refreshes).toHaveLength(1);
    expect(ended).toHaveBeenCalledOnce();
  });

  it('keeps the session through a retryable refresh failure: the valid token, then NetworkError', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    const issued = trackSignIns([60]);
    const client = createTestAuthClient();
    const ended = vi.fn();
    client.onChange(ended);
    await client.signIn(credentials);
    failRefreshes(() => HttpResponse.error());

    // Inside the margin but still valid: the backoff ends and the stored token is used.
    const stillValid = client.getAccessToken();
    await vi.advanceTimersByTimeAsync(30_000);
    await expect(stillValid).resolves.toBe(issued[0]);

    // Really expired, still offline: NetworkError, so the section can offer a retry.
    vi.setSystemTime(Date.now() + 61_000);
    const expired = client.getAccessToken();
    const expiredSettled = expired.catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(await expiredSettled).toMatchObject({ name: 'NetworkError' });

    // Back online after the 60 s cooldown: the same session refreshes.
    server.resetHandlers();
    vi.setSystemTime(Date.now() + 61_000);
    const back = await client.getAccessToken();
    expect(back !== null && isLiveMockAccessToken(back)).toBe(true);
    expect(ended).not.toHaveBeenCalled();
  });

  it('acts on a 401 only for the current token', async () => {
    const issued = trackSignIns([60]);
    const client = createTestAuthClient();
    const ended = vi.fn();
    client.onChange(ended);
    await client.signIn(credentials);
    const [firstToken = ''] = issued;

    const refreshed = await client.getAccessToken();
    expect(refreshed).not.toBe(firstToken);

    client.reportUnauthorized(firstToken);
    expect(ended).not.toHaveBeenCalled();
    expect(await client.getAccessToken()).toBe(refreshed);

    client.reportUnauthorized(refreshed ?? '');
    client.reportUnauthorized(refreshed ?? '');
    expect(ended).toHaveBeenCalledOnce();
    expect(await client.getAccessToken()).toBeNull();
  });

  it('acts on a 401 for a refreshed token even when no auth event reported it', async () => {
    // No forwarder runs, so only getAccessToken can keep the slot's token current.
    vi.spyOn(GoTrueClient.prototype, 'onAuthStateChange').mockReturnValue({
      data: { subscription: { id: 'silenced', callback: () => undefined, unsubscribe: () => undefined } },
    });
    const issued = trackSignIns([60]);
    const client = createTestAuthClient();
    const ended = vi.fn();
    client.onChange(ended);
    await client.signIn(credentials);

    const refreshed = await client.getAccessToken();
    expect(refreshed).not.toBe(issued[0]);

    client.reportUnauthorized(refreshed ?? '');
    expect(ended).toHaveBeenCalledOnce();
    expect(await client.getAccessToken()).toBeNull();
  });

  it('ends the session once for two parallel 401s', async () => {
    const client = createTestAuthClient();
    const ended = vi.fn();
    client.onChange(ended);
    connectSession(client);
    await client.signIn(credentials);
    server.use(
      http.get('/test/protected', () => HttpResponse.json(unauthorized.body, { status: 401 })),
    );
    const signal = new AbortController().signal;

    const results = await Promise.allSettled([
      getJson('/test/protected', (data) => data, signal),
      getJson('/test/protected', (data) => data, signal),
    ]);

    expect(results.map((result) => result.status)).toEqual(['rejected', 'rejected']);
    expect(ended).toHaveBeenCalledOnce();
  });
});

describe('fetchWithTimeout', () => {
  it('times out a response whose headers arrived but whose body never ends', async () => {
    server.use(
      http.get(`${authBase}/stalled`, () => {
        const neverEnds = new ReadableStream<Uint8Array>({
          start: () => undefined,
        });
        return new HttpResponse(neverEnds, { status: 200 });
      }),
    );

    await expect(fetchWithTimeout(50)(`${authBase}/stalled`)).rejects.toMatchObject({
      name: 'TimeoutError',
    });
  });

  it('hands back the status, headers and body it read, and a 204 without a body', async () => {
    server.use(
      http.get(`${authBase}/answer`, () =>
        HttpResponse.json({ code: 'x' }, { status: 400, headers: { 'X-Supabase-Api-Version': '2024-01-01' } }),
      ),
      http.post(`${authBase}/empty`, () => new HttpResponse(null, { status: 204 })),
    );
    const timedFetch = fetchWithTimeout(1000);

    const answer = await timedFetch(`${authBase}/answer`);
    expect(answer.status).toBe(400);
    expect(answer.headers.get('X-Supabase-Api-Version')).toBe('2024-01-01');
    await expect(answer.json()).resolves.toEqual({ code: 'x' });

    const empty = await timedFetch(`${authBase}/empty`, { method: 'POST' });
    expect(empty.status).toBe(204);
    expect(empty.body).toBeNull();
  });
});

describe('createSupabaseAuthClient: «Sair»', () => {
  it('drops the session even when the logout request fails', async () => {
    const client = createTestAuthClient();
    await client.signIn(credentials);
    server.use(http.post(`${authBase}/logout`, () => HttpResponse.error()));
    const logouts = recordRequests('/logout');

    await client.signOut();

    expect(await client.getAccessToken()).toBeNull();
    expect(logouts).toHaveLength(1);
  });

  it('never lets the old sign-out, still refreshing, undo a new sign-in', async () => {
    const issued = trackSignIns([60]);
    const refreshArrived = gate();
    const releaseRefresh = gate();
    server.use(
      http.post(`${authBase}/token`, async ({ request }) => {
        if (grantType(request) !== 'refresh_token') {
          return undefined;
        }
        refreshArrived.open();
        await releaseRefresh.opened;
        return gotrueResponse(refreshRejected);
      }),
    );
    const logouts = recordRequests('/logout');
    const client = createTestAuthClient();
    const ended = vi.fn();
    client.onChange(ended);
    await client.signIn(credentials);

    const signingOut = client.signOut();
    expect(await client.getAccessToken()).toBeNull();

    // The old session is inside the margin, so its sign-out refreshes first.
    await refreshArrived.opened;
    expect((await client.signIn(credentials)).ok).toBe(true);
    releaseRefresh.open();
    await signingOut;

    const [oldToken, newToken = ''] = issued;
    expect(await client.getAccessToken()).toBe(newToken);
    expect(isLiveMockAccessToken(newToken)).toBe(true);
    expect(logouts.map(bearerOf)).toEqual([oldToken]);
    expect(ended).not.toHaveBeenCalled();
  });

  it('drops the session at once when «Sair» happens offline inside the refresh margin', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    trackSignIns([60]);
    const client = createTestAuthClient();
    const ended = vi.fn();
    client.onChange(ended);
    await client.signIn(credentials);
    failRefreshes(() => HttpResponse.error());
    server.use(http.post(`${authBase}/logout`, () => HttpResponse.error()));

    const signingOut = client.signOut();

    expect(await client.getAccessToken()).toBeNull();
    await vi.advanceTimersByTimeAsync(30_000);
    await signingOut;
    expect(await client.getAccessToken()).toBeNull();
    expect(ended).not.toHaveBeenCalled();
  });
});
