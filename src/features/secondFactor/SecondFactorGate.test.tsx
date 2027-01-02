import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';

import factorNameTaken from '../../../contracts/second-factor/v1/factor-name-taken.json';
import { brunoId } from '../../mocks/mockDirectory';
import { mockDevicesOf, resetMockSecondFactor } from '../../mocks/secondFactorStore';
import { fixtureResponse } from '../../mocks/sessionHandlers';
import { gate, recordRequests } from '../../test/authMocks';
import { expectFocusedPageTitle } from '../../test/pageTitle';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { secondFactorPaths } from './api/secondFactorApi';

function renderGated(path: string) {
  const user = userEvent.setup();
  return { ...renderRoute(path, { session: 'admin' }), user };
}


describe('the second factor gate of «Gestão» and «Dados»', () => {
  it('asks for the code before «Gestão» reads anything, then opens', async () => {
    resetMockSecondFactor('on');
    const staffReads = recordRequests('/admin/accounts');
    const { user } = renderGated('/gestao');

    const tile = await screen.findByRole('region', { name: 'Confirme que é você' });
    await expectFocusedPageTitle('Gestão');
    expect(staffReads).toEqual([]);

    await user.type(within(tile).getByRole('textbox', { name: 'Código de 6 dígitos' }), '123456');
    await user.click(within(tile).getByRole('button', { name: 'Confirmar' }));

    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'Confirme que é você' })).not.toBeInTheDocument();
    });
    await waitFor(() => {
      expect(staffReads.length).toBeGreaterThan(0);
    });
  });

  it('shows the ways back inside the tile', async () => {
    resetMockSecondFactor('on');
    const { user } = renderGated('/dados/saude');
    const tile = await screen.findByRole('region', { name: 'Confirme que é você' });

    await user.click(within(tile).getByRole('button', { name: 'Perdi acesso aos meus aparelhos' }));

    const help = screen.getByRole('region', { name: 'Sem acesso ao autenticador' });
    expect(within(help).getByText(/não desliga a verificação por e-mail/)).toBeInTheDocument();
    await user.click(within(help).getByRole('button', { name: 'Voltar' }));
    expect(screen.getByRole('region', { name: 'Confirme que é você' })).toBeInTheDocument();
  });

  it('says «Verificando acesso…» while the status is read', async () => {
    resetMockSecondFactor('on');
    const held = gate();
    server.use(
      http.get(secondFactorPaths.status, async () => {
        await held.opened;
        return HttpResponse.error();
      }),
    );
    renderGated('/dados/saude');

    expect(await within(await screen.findByRole('main')).findByRole('status')).toHaveTextContent('Verificando acesso…');
    await expectFocusedPageTitle('Dados');
    held.open();
    // A status that cannot be read lets the area render: its own reads show what failed.
    await expectFocusedPageTitle('Dados: saúde');
  });

  it('leaves «Denúncias» outside', async () => {
    resetMockSecondFactor('on');
    renderGated('/gestao/denuncias');

    expect(await screen.findByRole('heading', { level: 1, name: /Denúncias/ })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Confirme que é você' })).not.toBeInTheDocument();
  });

  it('asks an admin with no device to register one once the requirement started', async () => {
    resetMockSecondFactor('required');
    const { user } = renderGated('/dados/saude');
    const tile = await screen.findByRole('region', { name: 'Ative a verificação em duas etapas' });
    await expectFocusedPageTitle('Dados');

    const opener = within(tile).getByRole('button', { name: 'Ativar agora' });
    await user.click(opener);
    let dialog = screen.getByRole('dialog', { name: 'Ativar a verificação em duas etapas' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => {
      expect(opener).toHaveFocus();
    });

    await user.click(opener);
    dialog = screen.getByRole('dialog', { name: 'Ativar a verificação em duas etapas' });
    const name = within(dialog).getByRole('textbox', { name: 'Nome do aparelho' });
    expect(name).toHaveValue('Celular');
    await user.click(within(dialog).getByRole('button', { name: 'Continuar' }));

    const qr = await within(dialog).findByRole('img', { name: 'QR code para o app autenticador' });
    expect(qr.getAttribute('src')).toMatch(/^data:image\/svg\+xml;base64,/);
    expect(within(dialog).getByText('JBSW Y3DP EHPK 3PXP JBSW Y3DP EHPK 3PXP')).toBeInTheDocument();
    expect(within(dialog).getByText(/confirmar «Celular»/)).toBeInTheDocument();

    await user.type(within(dialog).getByRole('textbox', { name: 'Código de 6 dígitos' }), '123456');
    await user.click(within(dialog).getByRole('button', { name: 'Ativar' }));

    await expectFocusedPageTitle('Dados: saúde');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mockDevicesOf(brunoId).map(({ name: deviceName }) => deviceName)).toEqual(['Celular']);
  });

  it('checks the device name, and says why a registration was refused', async () => {
    resetMockSecondFactor('required');
    const { user } = renderGated('/gestao');
    await user.click(await screen.findByRole('button', { name: 'Ativar agora' }));
    const dialog = screen.getByRole('dialog');
    const name = within(dialog).getByRole('textbox', { name: 'Nome do aparelho' });

    await user.clear(name);
    await user.click(within(dialog).getByRole('button', { name: 'Continuar' }));
    expect(await within(dialog).findByText('Dê um nome de até 32 caracteres ao aparelho.')).toBeInTheDocument();
    expect(name).toHaveFocus();

    const held = gate();
    server.use(
      http.post(secondFactorPaths.factors, async () => {
        await held.opened;
        return fixtureResponse(factorNameTaken);
      }),
    );
    await user.type(name, 'Celular');
    await user.click(within(dialog).getByRole('button', { name: 'Continuar' }));
    await user.click(await within(dialog).findByRole('button', { name: 'Preparando…' }));
    held.open();

    expect(await within(dialog).findByText('Você já tem um aparelho com esse nome. Escolha outro.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(codeFieldAbsent()).toBe(true);
  });
});

function codeFieldAbsent(): boolean {
  return screen.queryByRole('textbox', { name: 'Código de 6 dígitos' }) === null;
}

