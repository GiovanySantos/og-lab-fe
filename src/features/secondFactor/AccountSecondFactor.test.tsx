import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';

import self from '../../../contracts/admin/v1/self.json';
import { anaId, brunoId, findMockAccount } from '../../mocks/mockDirectory';
import { mockDevicesOf, removeAllMockDevices, resetMockSecondFactor } from '../../mocks/secondFactorStore';
import { fixtureResponse } from '../../mocks/sessionHandlers';
import { gate, recordRequests } from '../../test/authMocks';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { adminRoleId } from '../gestao/api/adminContract';
import { secondFactorPaths } from './api/secondFactorApi';
// Loaded up front, so the route's lazy import resolves at once.
import '../gestao/people/PeoplePage';

const celular = { id: '7a3e9c15-2b4d-4f6a-8c1e-5d9b0a7f3e24', name: 'Celular', createdAt: '2026-12-23T14:05:12.000Z' };

/** Ana Souza holds `admin` with one device; Bruno, signed in, has none, so the gate lets him in. */
async function openRecord(name: RegExp) {
  resetMockSecondFactor('team');
  removeAllMockDevices(brunoId);
  const user = userEvent.setup();
  renderRoute('/gestao/pessoas', { session: 'admin' });
  const list = await screen.findByRole('list', { name: 'Contas' });
  await user.click(within(list).getByRole('button', { name }));
  const record = screen.getAllByRole('dialog').at(-1);
  if (record === undefined) {
    throw new Error('The person dialog did not open');
  }
  return { user, record };
}

const section = (record: HTMLElement) => within(record).getByRole('region', { name: 'Verificação em duas etapas' });

describe('«Remover verificação» in «Pessoas»', () => {
  it('removes another admin\u2019s verification after a confirmation', async () => {
    const { user, record } = await openRecord(/^Ana Souza/);

    expect(await within(section(record)).findByText(/^Ligada, com 1 aparelho\./)).toBeInTheDocument();
    await user.click(within(section(record)).getByRole('button', { name: 'Remover verificação' }));

    let confirm = screen.getByRole('dialog', { name: 'Remover a verificação de Ana Souza?' });
    expect(confirm).toHaveAccessibleDescription(/nunca só por e-mail\. A remoção fica no registro de auditoria\.$/);
    expect(within(confirm).getByRole('button', { name: 'Cancelar' })).toHaveFocus();
    await user.click(within(confirm).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog', { name: 'Remover a verificação de Ana Souza?' })).not.toBeInTheDocument();

    await user.click(within(section(record)).getByRole('button', { name: 'Remover verificação' }));
    confirm = screen.getByRole('dialog', { name: 'Remover a verificação de Ana Souza?' });
    await user.click(within(confirm).getByRole('button', { name: 'Remover verificação' }));

    expect(await screen.findByText('Verificação em duas etapas de Ana Souza removida.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mockDevicesOf(anaId)).toEqual([]);
  });

  it('counts the devices, and says when there is none', async () => {
    server.use(
      http.get(secondFactorPaths.account(anaId), () =>
        HttpResponse.json({ secondFactor: { factors: [celular, { ...celular, id: 'c4f81b2e-6d3a-4e9c-b05f-2a7d9e1c8b63', name: 'Tablet' }] } }),
      ),
    );
    const { record } = await openRecord(/^Ana Souza/);
    expect(await within(section(record)).findByText(/^Ligada, com 2 aparelhos\./)).toBeInTheDocument();
  });

  it('says «Desligada» for an admin with no device', async () => {
    server.use(http.get(secondFactorPaths.account(anaId), () => HttpResponse.json({ secondFactor: { factors: [] } })));
    const { record } = await openRecord(/^Ana Souza/);

    expect(await within(section(record)).findByText('Desligada: nenhum aparelho cadastrado.')).toBeInTheDocument();
    expect(within(record).queryByRole('button', { name: 'Remover verificação' })).not.toBeInTheDocument();
  });

  it('reads again after a failure', async () => {
    const held = gate();
    server.use(
      http.get(
        secondFactorPaths.account(anaId),
        async () => {
          await held.opened;
          return HttpResponse.error();
        },
        { once: true },
      ),
    );
    const { user, record } = await openRecord(/^Ana Souza/);

    expect(within(section(record)).getByText('Lendo os aparelhos…')).toBeInTheDocument();
    held.open();
    expect(await within(section(record)).findByText('Não foi possível ler os aparelhos agora.')).toBeInTheDocument();
    await user.click(within(section(record)).getByRole('button', { name: 'Tentar de novo' }));
    expect(await within(section(record)).findByText(/^Ligada, com 1 aparelho\./)).toBeInTheDocument();
  });

  it('says why a removal was refused, keeping the confirmation open', async () => {
    server.use(http.post(secondFactorPaths.accountRemove(anaId), () => fixtureResponse(self)));
    const { user, record } = await openRecord(/^Ana Souza/);
    await user.click(await within(section(record)).findByRole('button', { name: 'Remover verificação' }));
    const confirm = screen.getByRole('dialog', { name: 'Remover a verificação de Ana Souza?' });
    await user.click(within(confirm).getByRole('button', { name: 'Remover verificação' }));

    expect(await within(confirm).findByText('Remova os seus aparelhos em «Perfil».')).toBeInTheDocument();
    await user.click(within(confirm).getByRole('button', { name: 'Cancelar' }));
    await user.click(within(section(record)).getByRole('button', { name: 'Remover verificação' }));
    expect(within(screen.getByRole('dialog', { name: 'Remover a verificação de Ana Souza?' })).queryByText(/Perfil/)).not.toBeInTheDocument();
  });

  it('is never offered on the admin\u2019s own account nor on a member\u2019s', async () => {
    const reads = recordRequests('/admin/accounts/:id/second-factor');
    const { user, record } = await openRecord(/^Bruno Lima/);

    expect(within(record).queryByRole('region', { name: 'Verificação em duas etapas' })).not.toBeInTheDocument();
    await user.click(within(record).getByRole('button', { name: 'Cancelar' }));
    await user.click(within(screen.getByRole('list', { name: 'Contas' })).getByRole('button', { name: /^Carla Mendes/ }));
    expect(findMockAccount(anaId)?.roleIds).toContain(adminRoleId);
    await waitFor(() => {
      expect(screen.getAllByRole('dialog')).toHaveLength(1);
    });
    expect(screen.queryByRole('region', { name: 'Verificação em duas etapas' })).not.toBeInTheDocument();
    expect(reads).toEqual([]);
  });
});
