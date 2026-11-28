import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import refreshRejected from '../../../contracts/auth/v1/refresh.rejected.json';
import { academyHandlers } from '../../mocks/academyHandlers';
import { gotrueResponse } from '../../mocks/authHandlers';
import { failRefreshes, grantType, recordRequests, trackSignIns } from '../../test/authMocks';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { createTestAuthClient } from '../../test/testAuthClient';

const expiredNotice = 'Sua sessão expirou. Entre de novo para continuar.';
const consoleMethods = ['log', 'info', 'warn', 'error', 'debug'] as const;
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
  return {
    channelNames,
    setItem: vi.spyOn(Storage.prototype, 'setItem'),
    cookieSetter: vi.spyOn(Document.prototype, 'cookie', 'set'),
    console: consoleMethods.map((method) => vi.spyOn(console, method)),
  };
}

function expectNoTokenOutsideMemory() {
  expect(localStorage.length).toBe(0);
  expect(sessionStorage.length).toBe(0);
  expect(document.cookie).toBe('');
  for (const shape of tokenShapes) {
    // jsdom starts with `history.state` null, which serializes to "null".
    expect(JSON.stringify(window.history.state)).not.toMatch(shape);
    expect(window.location.href).not.toMatch(shape);
  }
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
    const { router } = renderRoute('/academia', { authClient: createTestAuthClient() });

    await signIn(user);
    expect(await screen.findAllByRole('article')).not.toHaveLength(0);
    expect(tokenRequests.map(grantType)).toEqual(['password', 'refresh_token']);
    expectNoTokenOutsideMemory();

    await user.click(within(screen.getByRole('banner')).getByRole('button', { name: 'Sair' }));
    expect(await screen.findByText('Você saiu da sua conta.')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/entrar');
    expectNoTokenOutsideMemory();

    expect(leaks.setItem).not.toHaveBeenCalled();
    expect(leaks.cookieSetter).not.toHaveBeenCalled();
    expect(leaks.channelNames).toEqual([]);
    for (const method of leaks.console) {
      expect(method).not.toHaveBeenCalled();
    }
  });

  it('ends the session on a 401 from the API and returns to the same page after signing in', async () => {
    const user = userEvent.setup();
    const { router, queryClient } = renderRoute('/academia', {
      authClient: createTestAuthClient(),
    });
    server.use(...academyHandlers({ courses: 'default', liveClasses: 'default', session: 'expired' }));

    await signIn(user);

    expect(await screen.findByText(expiredNotice)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/entrar');
    expect(router.state.location.search).toBe('?voltar=%2Facademia');
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);

    server.resetHandlers();
    await signIn(user);

    expect(await screen.findAllByRole('article')).not.toHaveLength(0);
    expect(router.state.location.pathname).toBe('/academia');
  });

  it('ends the session when Supabase rejects the refresh of an expired token', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const user = userEvent.setup();
    const { router, queryClient } = renderRoute('/academia', {
      authClient: createTestAuthClient(),
    });

    await signIn(user);
    expect(await screen.findAllByRole('article')).not.toHaveLength(0);

    failRefreshes(() => gotrueResponse(refreshRejected));
    vi.setSystemTime(Date.now() + 3_601_000);
    // The next API call ("Tentar novamente", a refocus) needs the token, which needs the refresh.
    void queryClient.refetchQueries();

    expect(await screen.findByText(expiredNotice)).toBeInTheDocument();
    expect(router.state.location.search).toBe('?voltar=%2Facademia');
    await waitFor(() => {
      expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
    });
  });
});
