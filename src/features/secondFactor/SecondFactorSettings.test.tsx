import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';

import lastFactor from '../../../contracts/second-factor/v1/last-factor.json';
import { brunoId } from '../../mocks/mockDirectory';
import { mockDevicesOf, resetMockSecondFactor } from '../../mocks/secondFactorStore';
import { fixtureResponse } from '../../mocks/sessionHandlers';
import { gate, recordRequests } from '../../test/authMocks';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { profilePaths } from '../perfil/api/profileApi';
import { secondFactorPaths } from './api/secondFactorApi';

const tabletId = 'c4f81b2e-6d3a-4e9c-b05f-2a7d9e1c8b63';

async function openProfile(session: 'signedIn' | 'admin' = 'admin') {
  const user = userEvent.setup();
  const rendered = renderRoute('/perfil', { session });
  await screen.findByLabelText('Apelido');
  return { ...rendered, user };
}

const senha = () => screen.getByRole('region', { name: 'Senha' });
const dialog = () => screen.getByRole('dialog', { name: 'Verificação em duas etapas' });

async function typeCode(user: ReturnType<typeof userEvent.setup>, within_: HTMLElement, submit = 'Confirmar') {
  await user.type(await within(within_).findByRole('textbox', { name: 'Código de 6 dígitos' }), '123456');
  await user.click(within(within_).getByRole('button', { name: submit }));
}

describe('«Verificação em duas etapas» in «Perfil»', () => {
  it('is not there for a member, who sends no second factor request', async () => {
    const reads = recordRequests(secondFactorPaths.status);
    await openProfile('signedIn');

    expect(screen.queryByText('Verificação em duas etapas')).not.toBeInTheDocument();
    expect(reads).toEqual([]);
  });

  it('turns it on for an admin with no device: name, QR code, code', async () => {
    const { user } = await openProfile();
    expect(await within(senha()).findByText('Desligada')).toBeInTheDocument();

    const opener = within(senha()).getByRole('button', { name: 'Ativar' });
    await user.click(opener);
    expect(within(dialog()).getByRole('textbox', { name: 'Nome do aparelho' })).toHaveValue('Celular');
    await user.click(within(dialog()).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => {
      expect(opener).toHaveFocus();
    });

    await user.click(opener);
    await user.click(within(dialog()).getByRole('button', { name: 'Continuar' }));
    await within(dialog()).findByRole('img', { name: 'QR code para o app autenticador' });
    await typeCode(user, dialog(), 'Ativar');

    expect(await within(senha()).findByText('Pronto. A verificação em duas etapas está ligada.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await within(senha()).findByText('Ligada')).toBeInTheDocument();
    expect(within(senha()).getByRole('button', { name: 'Gerenciar' })).toBeInTheDocument();
  });

  it('warns about a single device, and adds a backup after a code from the first', async () => {
    resetMockSecondFactor('on');
    const { user } = await openProfile();
    await user.click(await within(senha()).findByRole('button', { name: 'Gerenciar' }));

    const devices = within(dialog()).getByRole('list', { name: 'Aparelhos' });
    expect(within(devices).getByText('Celular')).toBeInTheDocument();
    expect(within(devices).queryByRole('button', { name: /^Remover/ })).not.toBeInTheDocument();
    expect(within(dialog()).getByText('Cadastre um aparelho reserva.')).toBeInTheDocument();

    await user.click(within(dialog()).getByRole('button', { name: 'Adicionar aparelho reserva' }));
    expect(within(dialog()).getByRole('textbox', { name: 'Nome do aparelho' })).toHaveValue('Aparelho reserva');
    await user.click(within(dialog()).getByRole('button', { name: 'Continuar' }));

    // The session has not confirmed a code: one from «Celular» first, then the registration goes on.
    expect(await within(dialog()).findByText(/^Antes de adicionar outro aparelho/)).toBeInTheDocument();
    await typeCode(user, dialog());
    await within(dialog()).findByRole('img', { name: 'QR code para o app autenticador' });
    await typeCode(user, dialog(), 'Ativar');

    expect(await within(dialog()).findByText('Pronto. O aparelho foi cadastrado.')).toBeInTheDocument();
    await waitFor(() => {
      expect(within(within(dialog()).getByRole('list', { name: 'Aparelhos' })).getAllByRole('listitem')).toHaveLength(2);
    });
    expect(mockDevicesOf(brunoId).map(({ name }) => name)).toEqual(['Celular', 'Aparelho reserva']);

    await user.click(within(dialog()).getByRole('button', { name: 'Fechar' }));
    expect(await within(senha()).findByText('Pronto. O aparelho foi cadastrado.')).toBeInTheDocument();
  });

  it('goes back to the list from a registration and from a removal', async () => {
    resetMockSecondFactor('two');
    const { user } = await openProfile();
    await user.click(await within(senha()).findByRole('button', { name: 'Gerenciar' }));

    await user.click(within(dialog()).getByRole('button', { name: 'Adicionar aparelho reserva' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Continuar' }));
    await user.click(await within(dialog()).findByRole('button', { name: 'Cancelar' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Remover Tablet reserva' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Cancelar' }));
    expect(within(dialog()).getByRole('list', { name: 'Aparelhos' })).toBeInTheDocument();

    await user.click(within(dialog()).getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(within(senha()).queryByText(/^(?:Pronto|.*removido)/)).not.toBeInTheDocument();
  });

  it('removes a device after a recent code, and always keeps one', async () => {
    resetMockSecondFactor('two');
    const { user } = await openProfile();
    await user.click(await within(senha()).findByRole('button', { name: 'Gerenciar' }));
    expect(within(dialog()).getByText(/Sempre fica pelo menos um\.$/)).toBeInTheDocument();

    await user.click(within(dialog()).getByRole('button', { name: 'Remover Tablet reserva' }));
    expect(within(dialog()).getByText(/^Remover «Tablet reserva»\?/)).toBeInTheDocument();
    await user.click(within(dialog()).getByRole('button', { name: 'Remover aparelho' }));

    expect(await within(dialog()).findByText(/^Para remover «Tablet reserva», confirme que é você/)).toBeInTheDocument();
    expect(within(dialog()).getByRole('group', { name: 'Aparelho' })).toBeInTheDocument();
    await typeCode(user, dialog());

    expect(await within(dialog()).findByText('Aparelho removido.')).toBeInTheDocument();
    expect(mockDevicesOf(brunoId).map(({ id }) => id)).not.toContain(tabletId);
    await waitFor(() => {
      expect(within(dialog()).getByText('Cadastre um aparelho reserva.')).toBeInTheDocument();
    });
  });

  it('says why a removal was refused, and sends it once', async () => {
    resetMockSecondFactor('two');
    const removals: Request[] = [];
    const held = gate();
    server.use(
      http.post(secondFactorPaths.remove(tabletId), async ({ request }) => {
        removals.push(request);
        await held.opened;
        return fixtureResponse(lastFactor);
      }),
    );
    const { user } = await openProfile();
    await user.click(await within(senha()).findByRole('button', { name: 'Gerenciar' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Remover Tablet reserva' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Remover aparelho' }));
    await user.click(await within(dialog()).findByRole('button', { name: 'Removendo…' }));
    held.open();

    expect(await within(dialog()).findByText('Esse é o seu único aparelho. Cadastre outro antes de remover este.')).toBeInTheDocument();
    expect(removals).toHaveLength(1);
  });

  it('says so when the state cannot be read', async () => {
    server.use(http.get(secondFactorPaths.status, () => HttpResponse.error()));
    await openProfile();

    expect(await within(senha()).findByText('Não foi possível carregar a verificação em duas etapas agora.')).toBeInTheDocument();
  });
});

describe('a password change that asks for a code', () => {
  async function fill(user: ReturnType<typeof userEvent.setup>) {
    await user.type(within(senha()).getByLabelText('Senha atual'), 'Atual#123');
    await user.type(within(senha()).getByLabelText('Nova senha'), 'Nova#Senha1');
    await user.type(within(senha()).getByLabelText('Repita a nova senha'), 'Nova#Senha1');
    await user.click(within(senha()).getByRole('button', { name: 'Trocar senha' }));
  }

  it('confirms the code, then sends the same password again', async () => {
    resetMockSecondFactor('on');
    const requests = recordRequests(profilePaths.password);
    const { user } = await openProfile();
    await fill(user);

    const asked = await screen.findByRole('dialog', { name: 'Confirme que é você' });
    expect(within(asked).getByText(/^Para trocar a senha de uma conta com verificação em duas etapas/)).toBeInTheDocument();
    await typeCode(user, asked);

    expect(await within(senha()).findByText('Senha trocada.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(requests).toHaveLength(2);
    await expect(requests[1]?.json()).resolves.toEqual({ currentPassword: 'Atual#123', newPassword: 'Nova#Senha1' });
  });

  it('drops the change when the person closes the question', async () => {
    resetMockSecondFactor('on');
    const requests = recordRequests(profilePaths.password);
    const { user } = await openProfile();
    await fill(user);
    await screen.findByRole('dialog', { name: 'Confirme que é você' });

    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(requests).toHaveLength(1);
    expect(within(senha()).getByLabelText('Nova senha')).toHaveValue('Nova#Senha1');
  });

  it('offers to read the devices again when they cannot be read', async () => {
    resetMockSecondFactor('on');
    server.use(http.get(secondFactorPaths.status, () => HttpResponse.error()));
    const { user } = await openProfile();
    await fill(user);
    const asked = await screen.findByRole('dialog', { name: 'Confirme que é você' });

    expect(await within(asked).findByText('Não foi possível carregar os seus aparelhos agora.')).toBeInTheDocument();
    server.resetHandlers();
    await user.click(within(asked).getByRole('button', { name: 'Tentar novamente' }));
    expect(await within(asked).findByRole('textbox', { name: 'Código de 6 dígitos' })).toBeInTheDocument();
  });
});
