import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';

import rateLimited from '../../../contracts/session/v1/rate-limited.json';
import unavailable from '../../../contracts/session/v1/unavailable.json';
import { brunoId, findMockAccount } from '../../mocks/mockDirectory';
import { mockDevicesOf, resetMockSecondFactor } from '../../mocks/secondFactorStore';
import { fixtureResponse } from '../../mocks/sessionHandlers';
import { gate, recordRequests } from '../../test/authMocks';
import { expectFocusedPageTitle } from '../../test/pageTitle';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { createTestAuthClient } from '../../test/testAuthClient';
import { sessionPaths } from '../auth/authClient';
import { secondFactorPaths } from './api/secondFactorApi';

const celularId = '7a3e9c15-2b4d-4f6a-8c1e-5d9b0a7f3e24';
const tabletId = 'c4f81b2e-6d3a-4e9c-b05f-2a7d9e1c8b63';

/** Signs in on «Entrar» with a real client, as Bruno (his own password set) unless `email` says otherwise. */
async function signIn(path = '/entrar?voltar=%2Fperfil', email = 'bruno.lima@example.com') {
  const bruno = findMockAccount(brunoId);
  if (bruno !== undefined) {
    bruno.mustChangePassword = false;
  }
  const user = userEvent.setup();
  const rendered = renderRoute(path, { authClient: createTestAuthClient() });
  await user.type(await screen.findByRole('textbox', { name: 'E-mail' }), email);
  await user.type(screen.getByLabelText('Senha'), 'uma senha qualquer');
  await user.click(screen.getByRole('button', { name: 'Entrar' }));
  return { ...rendered, user };
}

const codeField = () => screen.getByRole('textbox', { name: 'Código de 6 dígitos' });

describe('the sign-in step of the second factor', () => {
  it('asks an admin with a device for the code, then goes where the sign-in was going', async () => {
    resetMockSecondFactor('on');
    const confirmations = recordRequests(sessionPaths.secondFactor);
    const { user, router } = await signIn();

    await expectFocusedPageTitle('Confirme que é você');
    expect(document.title).toBe('Confirme que é você · OGLAB');
    expect(codeField()).toHaveAttribute('inputmode', 'numeric');
    expect(codeField()).toHaveAttribute('autocomplete', 'one-time-code');
    expect(screen.queryByRole('group', { name: 'Aparelho' })).not.toBeInTheDocument();

    await user.type(codeField(), '123 456');
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/perfil');
    });
    await expect(confirmations[0]?.json()).resolves.toEqual({ factorId: celularId, code: '123456' });
  });

  it('checks the six digits before sending, and clears a wrong code', async () => {
    resetMockSecondFactor('on');
    const confirmations = recordRequests(sessionPaths.secondFactor);
    const { user } = await signIn();
    await expectFocusedPageTitle('Confirme que é você');

    await user.type(codeField(), '12345');
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(await screen.findByText('Digite os 6 números do código.')).toBeInTheDocument();
    expect(codeField()).toHaveFocus();
    expect(confirmations).toHaveLength(0);

    await user.clear(codeField());
    await user.type(codeField(), '654321');
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));

    expect(await screen.findByText(/^Código incorreto ou vencido/)).toBeInTheDocument();
    expect(codeField()).toHaveValue('');
    expect(codeField()).toHaveFocus();
  });

  it.each([
    ['a rate limit', () => fixtureResponse(rateLimited), /^Muitas tentativas seguidas/],
    ['a 503', () => fixtureResponse(unavailable), /^Não foi possível confirmar o código agora/],
  ])('says so on %s', async (_case, answer, message) => {
    resetMockSecondFactor('on');
    const { user } = await signIn();
    await expectFocusedPageTitle('Confirme que é você');
    server.use(http.post(sessionPaths.secondFactor, answer));

    await user.type(codeField(), '123456');
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));

    expect(await screen.findByText(message)).toBeInTheDocument();
  });

  it('reads «Confirmando…» while the code is checked, and lets the person pick the device', async () => {
    resetMockSecondFactor('two');
    const confirmations: Request[] = [];
    const { user } = await signIn();
    await expectFocusedPageTitle('Confirme que é você');
    const devices = screen.getByRole('group', { name: 'Aparelho' });

    expect(within(devices).getByRole('radio', { name: 'Celular' })).toBeChecked();
    await user.click(within(devices).getByRole('radio', { name: 'Tablet reserva' }));

    const held = gate();
    server.use(
      http.post(sessionPaths.secondFactor, async ({ request }) => {
        confirmations.push(request);
        await held.opened;
        return HttpResponse.error();
      }),
    );
    await user.type(codeField(), '123456');
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));
    const busy = await screen.findByRole('button', { name: 'Confirmando…' });
    await user.click(busy);
    held.open();

    expect(await screen.findByText(/^Não foi possível confirmar o código agora/)).toBeInTheDocument();
    expect(confirmations).toHaveLength(1);
    await expect(confirmations[0]?.json()).resolves.toEqual({ factorId: tabletId, code: '123456' });
  });

  it('shows the ways back without e-mail, and «Sair»', async () => {
    resetMockSecondFactor('on');
    const { user, router } = await signIn();
    await expectFocusedPageTitle('Confirme que é você');

    await user.click(screen.getByRole('button', { name: 'Perdi acesso aos meus aparelhos' }));

    await expectFocusedPageTitle('Sem acesso ao autenticador');
    expect(screen.getByText(/não desliga a verificação por e-mail/)).toBeInTheDocument();
    expect(screen.getByText(/Gestão › Pessoas/)).toBeInTheDocument();
    expect(screen.getByText(/painel/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Voltar' }));
    await expectFocusedPageTitle('Confirme que é você');

    await user.click(screen.getByRole('button', { name: 'Perdi acesso aos meus aparelhos' }));
    await user.click(await screen.findByRole('button', { name: 'Sair' }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/entrar');
    });
    expect(await screen.findByRole('textbox', { name: 'E-mail' })).toBeInTheDocument();
  });

  it('lets an admin with no device and a student through at once', async () => {
    const statusReads = recordRequests(secondFactorPaths.status);
    const { router } = await signIn();

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/perfil');
    });
    expect(statusReads).toHaveLength(1);
    expect(mockDevicesOf(brunoId)).toEqual([]);
  });

  it('never asks a student', async () => {
    const statusReads = recordRequests(secondFactorPaths.status);
    const { router } = await signIn('/entrar?voltar=%2Fperfil', 'ana.souza@example.com');

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/perfil');
    });
    expect(statusReads).toHaveLength(0);
  });

  it('goes on when the status cannot be read: the gates ask again', async () => {
    resetMockSecondFactor('on');
    server.use(http.get(secondFactorPaths.status, () => HttpResponse.error()));
    const { router } = await signIn();

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/perfil');
    });
  });
});
