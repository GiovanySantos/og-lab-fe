import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import unavailable from '../../../contracts/session/v1/unavailable.json';
import { fixtureResponse, mockCookie, resetMockSessions } from '../../mocks/sessionHandlers';
import { answerRefreshes, gate, recordRequests } from '../../test/authMocks';
import { renderAcademiaRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { createTestAuthClient } from '../../test/testAuthClient';
import { sessionPaths } from './authClient';
import { expectFocusedPageTitle } from '../../test/pageTitle';

const failedText = 'Não foi possível verificar seu acesso agora.';

function renderAfterReload(path: string) {
  return renderAcademiaRoute(path, { authClient: createTestAuthClient(), startReason: 'expired' });
}

describe('restoring the session after a reload (criterion 13)', () => {
  it('shows «Verificando acesso…» before the answer, then returns to the same page', async () => {
    resetMockSessions('remember');
    const held = gate();
    server.use(
      http.post(sessionPaths.refresh, async () => {
        await held.opened;
      }),
    );
    const { router } = renderAfterReload('/academia?courses=empty');

    expect(screen.getByRole('status')).toHaveTextContent('Verificando acesso…');
    held.open();

    // The h1 takes focus in an effect after it appears, which a loaded machine may run later.
    const title = await screen.findByRole('heading', { level: 1, name: 'Academia OG' });
    await waitFor(() => {
      expect(title).toHaveFocus();
    });
    expect(router.state.location.pathname).toBe('/academia');
    expect(router.state.location.search).toBe('?courses=empty');
  });

  it('lands on /entrar with the expired notice and voltar when the cookie is gone', async () => {
    const { router } = renderAfterReload('/academia');

    expect(await screen.findByText('Sua sessão expirou. Entre de novo para continuar.')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/entrar');
    expect(router.state.location.search).toBe('?voltar=%2Facademia');
  });

  it('shows restoreFailed on a 503, and «Tentar novamente» asks again', async () => {
    const user = userEvent.setup();
    resetMockSessions('remember');
    answerRefreshes(unavailable);
    const refreshes = recordRequests(sessionPaths.refresh);
    const { router } = renderAfterReload('/academia');

    const retry = await screen.findByRole('button', { name: 'Tentar novamente' });
    expect(screen.getByRole('alert')).toHaveTextContent(failedText);
    expect(retry).toHaveAccessibleDescription(failedText);
    expect(screen.getByRole('button', { name: 'Entrar com e-mail e senha' })).toBeInTheDocument();
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    // The private page cannot name itself yet: the tab says what is happening.
    expect(document.title).toBe('Verificando acesso · OGLAB');
    expect(refreshes).toHaveLength(1);

    server.resetHandlers();
    const counted = recordRequests(sessionPaths.refresh);
    await user.click(retry);

    expect(await screen.findByRole('heading', { level: 1, name: 'Academia OG' })).toBeInTheDocument();
    expect(counted).toHaveLength(1);
    expect(router.state.location.pathname).toBe('/academia');
  });

  it('keeps «Tentar novamente» in place while it asks, and reads the alert again on a new failure', async () => {
    const user = userEvent.setup();
    const held = gate();
    let attempts = 0;
    server.use(
      http.post(sessionPaths.refresh, async () => {
        attempts += 1;
        if (attempts > 1) {
          await held.opened;
        }
        return fixtureResponse(unavailable);
      }),
    );
    renderAfterReload('/academia');
    const retry = await screen.findByRole('button', { name: 'Tentar novamente' });
    const firstAlert = screen.getByRole('alert');

    await user.click(retry);
    expect(retry).toHaveTextContent('Verificando acesso…');
    expect(retry).toHaveFocus();
    held.open();

    await waitFor(() => {
      expect(retry).toHaveTextContent('Tentar novamente');
    });
    expect(retry).toHaveFocus();
    // A new element: inserted with its text, so a screen reader reads it again.
    expect(screen.getByRole('alert')).not.toBe(firstAlert);
    expect(screen.getByRole('alert')).toHaveTextContent(failedText);
  });

  it('shows the same panel on /entrar, not the form, while the state lasts', async () => {
    answerRefreshes(unavailable);
    renderAcademiaRoute('/entrar', { authClient: createTestAuthClient() });

    expect(await screen.findByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Entrar' })).toBeInTheDocument();
    expect(screen.queryByLabelText('E-mail')).not.toBeInTheDocument();
  });

  it('«Entrar com e-mail e senha» sends nothing, shows the form keeping voltar, and a sign-in replaces the cookie (N2)', async () => {
    const user = userEvent.setup();
    resetMockSessions('restore-failed');
    const failingCookie = mockCookie();
    const refreshes = recordRequests(sessionPaths.refresh);
    const { router } = renderAfterReload('/academia?courses=empty');

    await user.click(await screen.findByRole('button', { name: 'Entrar com e-mail e senha' }));

    const title = await screen.findByRole('heading', { level: 1, name: 'Entrar' });
    await waitFor(() => {
      expect(title).toHaveFocus();
    });
    expect(screen.getByLabelText('E-mail')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?voltar=%2Facademia%3Fcourses%3Dempty');
    expect(refreshes).toHaveLength(1);

    await user.type(screen.getByLabelText('E-mail'), 'ana.souza@example.com');
    await user.type(screen.getByLabelText('Senha'), 'senha');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByRole('link', { name: 'Continuar aula' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/academia');
    expect(mockCookie()).not.toBe(failingCookie);
    expect(mockCookie()).not.toBeNull();
  });

  it('«Entrar com e-mail e senha» on /entrar itself moves focus to the h1, with the form', async () => {
    const user = userEvent.setup();
    resetMockSessions('restore-failed');
    renderAcademiaRoute('/entrar?voltar=%2Facademia', { authClient: createTestAuthClient() });

    await user.click(await screen.findByRole('button', { name: 'Entrar com e-mail e senha' }));

    expect(await screen.findByLabelText('E-mail')).toBeInTheDocument();
    await expectFocusedPageTitle('Entrar');
  });
});
