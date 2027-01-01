import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import createDefault from '../../../contracts/session/v1/create.default.json';
import unavailable from '../../../contracts/session/v1/unavailable.json';
import { academyPaths } from '../academia/api/academyQueries';
import { academyHandlers } from '../../mocks/academyHandlers';
import { fixtureResponse, mockCookie } from '../../mocks/sessionHandlers';
import { issueShortLivedTokens, recordRequests } from '../../test/authMocks';
import { findTokenLeaks, spyOnEveryLeak, trackLocations } from '../../test/leakChecks';
import { renderAcademiaRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { createTestAuthClient } from '../../test/testAuthClient';
import { type AuthClient, sessionPaths } from './authClient';
import { expectFocusedPageTitle } from '../../test/pageTitle';

const expiredNotice = 'Sua sessão expirou. Entre de novo para continuar.';

async function signIn(user: UserEvent, email = 'ana.souza@example.com') {
  await user.type(await screen.findByLabelText('E-mail'), email);
  await user.type(screen.getByLabelText('Senha'), 'senha');
  await user.click(screen.getByRole('button', { name: 'Entrar' }));
}

function signOutButton() {
  return within(screen.getByRole('banner')).getByRole('button', { name: /^(Sair|Saindo…)$/ });
}

/** A client that leaks its token into `sessionStorage`, for the negative control. */
function leakyClient(client: AuthClient): AuthClient {
  return {
    ...client,
    getAccessToken: async () => {
      const token = await client.getAccessToken();
      if (token !== null) {
        sessionStorage.setItem('leak', token);
      }
      return token;
    },
  };
}

/** Sign-in, a scheduled refresh, a reload that restores, «Sair»; returns what the leak checks saw. */
async function fullSessionRound(wrap: (client: AuthClient) => AuthClient = (client) => client) {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], shouldAdvanceTime: true });
  issueShortLivedTokens(90);
  // No live class, so the academia shell's live-class notice has no class id to keep on the
  // device: the check below then holds web storage to nothing at all.
  server.use(...academyHandlers({ courses: 'default', liveClasses: 'default', live: 'empty' }, undefined, ['live']));
  const leaks = spyOnEveryLeak();
  const refreshes = recordRequests(sessionPaths.refresh);
  const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
  const first = renderAcademiaRoute('/academia', { authClient: wrap(createTestAuthClient()) });
  const firstLocations = trackLocations(first.router);

  await signIn(user);
  expect(await screen.findByRole('link', { name: 'Continuar aula' })).toBeInTheDocument();
  // The first one is the boot's restore, which found no cookie.
  expect(refreshes).toHaveLength(1);

  // The refresh is due 30 s after a 90 s token arrives.
  await vi.advanceTimersByTimeAsync(30_000);
  await waitFor(() => {
    expect(refreshes).toHaveLength(2);
  });
  const leaksBeforeReload = findTokenLeaks(firstLocations, first.queryClient);

  // A reload: a new app and a new client, and only the mock's cookie jar survives.
  cleanup();
  const second = renderAcademiaRoute('/academia', { authClient: wrap(createTestAuthClient()), startReason: 'expired' });
  const secondLocations = trackLocations(second.router);
  expect(await screen.findByRole('link', { name: 'Continuar aula' })).toBeInTheDocument();
  expect(refreshes).toHaveLength(3);

  await user.click(signOutButton());
  expect(await screen.findByText('Você saiu da sua conta.')).toBeInTheDocument();

  return {
    leaks,
    places: [...leaksBeforeReload, ...findTokenLeaks(secondLocations, second.queryClient)],
    queryClient: second.queryClient,
  };
}

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
  sessionStorage.clear();
});

describe('session flow: memory only (criterion 12)', () => {
  it('keeps the access token in memory through sign-in, a scheduled refresh, a reload and «Sair»', async () => {
    const { leaks, places, queryClient } = await fullSessionRound();

    expect(places).toEqual([]);
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
    expect(mockCookie()).toBeNull();
    leaks.expectNoneTripped();
  });

  it('negative control: a client that writes its token to sessionStorage trips the same check', async () => {
    const { leaks } = await fullSessionRound(leakyClient);

    expect(leaks.findings()).toEqual(['Storage.prototype.setItem', 'web storage']);
  });
});

describe('session flow: «Sair» (criterion 16)', () => {
  it('keeps the session and says so when the server does not confirm', async () => {
    const user = userEvent.setup();
    server.use(http.post(sessionPaths.logout, () => fixtureResponse(unavailable)));
    const { router } = renderAcademiaRoute('/academia', { authClient: createTestAuthClient() });
    await signIn(user);
    await screen.findByRole('link', { name: 'Continuar aula' });

    await user.click(signOutButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível sair agora. Verifique a conexão e tente de novo.',
    );
    expect(signOutButton()).toHaveTextContent('Sair');
    expect(signOutButton()).toHaveFocus();
    expect(router.state.location.pathname).toBe('/academia');
    expect(screen.getByRole('link', { name: 'Continuar aula' })).toBeInTheDocument();
  });

  it('reads «Saindo…» while the request runs, then lands on /entrar with the notice and an empty cache', async () => {
    const user = userEvent.setup();
    let release = (): void => undefined;
    server.use(
      http.post(sessionPaths.logout, async () => {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return new HttpResponse(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
      }),
    );
    const { router, queryClient } = renderAcademiaRoute('/academia', { authClient: createTestAuthClient() });
    await signIn(user);
    await screen.findByRole('link', { name: 'Continuar aula' });

    await user.click(signOutButton());
    expect(signOutButton()).toHaveTextContent('Saindo…');
    release();

    expect(await screen.findByText('Você saiu da sua conta.')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/entrar');
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
  });
});

describe('session flow: a lost session', () => {
  it('ends the session on a 401 the refresh cannot fix and returns to the same page after signing in', async () => {
    const user = userEvent.setup();
    const { router, queryClient } = renderAcademiaRoute('/academia', { authClient: createTestAuthClient() });
    server.use(...academyHandlers({ courses: 'default', liveClasses: 'default', session: 'expired' }));

    await signIn(user);

    expect(await screen.findByText(expiredNotice)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/entrar');
    expect(router.state.location.search).toBe('?voltar=%2Facademia');
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
    const loginTitle = await expectFocusedPageTitle('Entrar');
    expect(loginTitle).toHaveAccessibleDescription(expiredNotice);

    server.resetHandlers();
    await signIn(user);

    expect(await screen.findByRole('link', { name: 'Continuar aula' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/academia');
  });

  it('signs the tab out when a refresh brings another account, and never shows its data (M10, criterion 18)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const user = userEvent.setup();
    const { router, queryClient } = renderAcademiaRoute('/academia', { authClient: createTestAuthClient() });
    await signIn(user);
    await screen.findByRole('link', { name: 'Continuar aula' });
    const otherAccountReads: string[] = [];
    server.use(
      http.post(sessionPaths.refresh, () =>
        HttpResponse.json({
          session: {
            ...createDefault.body.session,
            accessToken: 'token-of-another-account',
            user: { ...createDefault.body.session.user, id: '3b9e7d21-5a4f-4e8c-b6d0-2c7f1e9a8b35' },
          },
        }),
      ),
      http.get(academyPaths.courses, ({ request }) => {
        otherAccountReads.push(request.headers.get('Authorization') ?? '');
      }),
    );

    vi.setSystemTime(Date.now() + 3_541_000);
    void queryClient.refetchQueries();

    expect(await screen.findByText(expiredNotice)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/entrar');
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
    expect(otherAccountReads).not.toContain('Bearer token-of-another-account');
  });
});
