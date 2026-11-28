import type { QueryClient } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import type { DataRouter, Location } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import refreshRejected from '../../../contracts/auth/v1/refresh.rejected.json';
import { academyHandlers } from '../../mocks/academyHandlers';
import { gotrueResponse } from '../../mocks/authHandlers';
import { failRefreshes, grantType, recordRequests, trackSignIns } from '../../test/authMocks';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { createTestAuthClient } from '../../test/testAuthClient';

const expiredNotice = 'Sua sessão expirou. Entre de novo para continuar.';
const consoleMethods = ['log', 'info', 'warn', 'error', 'debug', 'trace', 'dir', 'table'] as const;
// Every mock access token is JWT-shaped; every mock refresh token starts like this.
const tokenShapes = [/eyJ[\w-]+\.eyJ/, /mock-refresh-/];

async function signIn(user: UserEvent) {
  await user.type(await screen.findByLabelText('E-mail'), 'ana.souza@example.com');
  await user.type(screen.getByLabelText('Senha'), 'senha');
  await user.click(screen.getByRole('button', { name: 'Entrar' }));
}

function spyOnEveryLeak() {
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
  const setItem = vi.spyOn(Storage.prototype, 'setItem');
  const cookieSetter = vi.spyOn(Document.prototype, 'cookie', 'set');
  const console = consoleMethods.map((method) => vi.spyOn(globalThis.console, method));

  return {
    expectNoneTripped() {
      expect(setItem).not.toHaveBeenCalled();
      expect(cookieSetter).not.toHaveBeenCalled();
      expect(channelNames).toEqual([]);
      for (const method of console) {
        expect(method).not.toHaveBeenCalled();
      }
    },
  };
}

/**
 * Every location the router holds from now on. The memory router never writes
 * `window.history` or `window.location`, so its own state is what the app's URL and
 * history state really are.
 */
function trackLocations(router: DataRouter): Location[] {
  const seen = [router.state.location];
  router.subscribe((state) => {
    seen.push(state.location);
  });
  return seen;
}

/** The places, other than auth-js memory, that hold a token-shaped string. */
function findTokenLeaks(locations: readonly Location[], queryClient: QueryClient): string[] {
  const places: Readonly<Record<string, unknown>> = {
    'router locations': locations.map((location) => [
      location.pathname,
      location.search,
      location.hash,
      JSON.stringify(location.state),
    ]),
    'query cache': queryClient
      .getQueryCache()
      .getAll()
      .map((query) => ({ key: query.queryKey, state: query.state })),
    'mutation cache': queryClient
      .getMutationCache()
      .getAll()
      .map((mutation) => mutation.state),
  };

  return Object.entries(places)
    .filter(([, value]) => tokenShapes.some((shape) => shape.test(JSON.stringify(value))))
    .map(([place]) => place);
}

function expectNoTokenOutsideMemory(locations: readonly Location[], queryClient: QueryClient) {
  expect(localStorage.length).toBe(0);
  expect(sessionStorage.length).toBe(0);
  expect(document.cookie).toBe('');
  expect(findTokenLeaks(locations, queryClient)).toEqual([]);
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('session flow', () => {
  it('keeps the tokens in memory only through sign-in, /academia, a refresh and «Sair»', async () => {
    const leaks = spyOnEveryLeak();
    const user = userEvent.setup();
    // 60 s is inside the refresh margin, so the first academy call refreshes the token.
    trackSignIns([60]);
    const tokenRequests = recordRequests('/token');
    const { router, queryClient } = renderRoute('/academia', { authClient: createTestAuthClient() });
    const locations = trackLocations(router);

    await signIn(user);
    expect(await screen.findAllByRole('article')).not.toHaveLength(0);
    expect(tokenRequests.map(grantType)).toEqual(['password', 'refresh_token']);
    expectNoTokenOutsideMemory(locations, queryClient);

    await user.click(within(screen.getByRole('banner')).getByRole('button', { name: 'Sair' }));
    expect(await screen.findByText('Você saiu da sua conta.')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/entrar');
    expectNoTokenOutsideMemory(locations, queryClient);

    leaks.expectNoneTripped();
  });

  it('ends the session on a 401 from the API and returns to the same page after signing in', async () => {
    const leaks = spyOnEveryLeak();
    const user = userEvent.setup();
    const { router, queryClient } = renderRoute('/academia', {
      authClient: createTestAuthClient(),
    });
    const locations = trackLocations(router);
    server.use(...academyHandlers({ courses: 'default', liveClasses: 'default', session: 'expired' }));

    await signIn(user);

    expect(await screen.findByText(expiredNotice)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/entrar');
    expect(router.state.location.search).toBe('?voltar=%2Facademia');
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
    expectNoTokenOutsideMemory(locations, queryClient);
    // Focus moves from the academy page to the login h1, read with the expired notice.
    const loginTitle = screen.getByRole('heading', { level: 1, name: 'Entrar' });
    expect(loginTitle).toHaveFocus();
    expect(loginTitle).toHaveAccessibleDescription(expiredNotice);

    server.resetHandlers();
    await signIn(user);

    expect(await screen.findAllByRole('article')).not.toHaveLength(0);
    expect(router.state.location.pathname).toBe('/academia');
    expectNoTokenOutsideMemory(locations, queryClient);
    leaks.expectNoneTripped();
  });

  it('ends the session when Supabase rejects the refresh of an expired token', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const leaks = spyOnEveryLeak();
    const user = userEvent.setup();
    const { router, queryClient } = renderRoute('/academia', {
      authClient: createTestAuthClient(),
    });
    const locations = trackLocations(router);

    await signIn(user);
    expect(await screen.findAllByRole('article')).not.toHaveLength(0);
    expectNoTokenOutsideMemory(locations, queryClient);

    failRefreshes(() => gotrueResponse(refreshRejected));
    vi.setSystemTime(Date.now() + 3_601_000);
    // The next API call ("Tentar novamente", a refocus) needs the token, which needs the refresh.
    void queryClient.refetchQueries();

    expect(await screen.findByText(expiredNotice)).toBeInTheDocument();
    expect(router.state.location.search).toBe('?voltar=%2Facademia');
    await waitFor(() => {
      expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
    });
    expectNoTokenOutsideMemory(locations, queryClient);
    leaks.expectNoneTripped();
  });
});

describe('the token check itself', () => {
  async function signedInOnAcademia() {
    const user = userEvent.setup();
    const issued = trackSignIns();
    const rendered = renderRoute('/academia', { authClient: createTestAuthClient() });
    const locations = trackLocations(rendered.router);

    await signIn(user);
    await screen.findAllByRole('article');
    const [token = ''] = issued;
    expect(findTokenLeaks(locations, rendered.queryClient)).toEqual([]);
    return { ...rendered, locations, token };
  }

  it.each([
    ['search', (router: DataRouter, token: string) => router.navigate(`/academia?t=${token}`)],
    ['hash', (router: DataRouter, token: string) => router.navigate(`/academia#${token}`)],
    ['state', (router: DataRouter, token: string) => router.navigate('/academia', { state: { token } })],
  ])('negative control: a navigation carrying the token in its %s fails it', async (_part, go) => {
    const { router, queryClient, locations, token } = await signedInOnAcademia();

    await go(router, token);

    expect(findTokenLeaks(locations, queryClient)).toEqual(['router locations']);
  });

  it('negative control: a token in the query cache or the mutation cache fails it', async () => {
    const { queryClient, locations, token } = await signedInOnAcademia();

    queryClient.setQueryData(['leak'], { token });
    const mutation = queryClient
      .getMutationCache()
      .build(queryClient, { mutationFn: (value: string) => Promise.resolve(value.length) });
    await mutation.execute(token);

    expect(findTokenLeaks(locations, queryClient)).toEqual(['query cache', 'mutation cache']);
  });
});
