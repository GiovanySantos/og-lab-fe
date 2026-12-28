import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import unavailable from '../../../../contracts/admin/v1/unavailable.json';
import { buttonClasses } from '../../../components/buttonClasses';
import { connectSession } from '../../../lib/session';
import { adminHandlers } from '../../../mocks/adminHandlers';
import { brunoId, mockAccounts } from '../../../mocks/mockDirectory';
import { mockMails } from '../../../mocks/mockMailbox';
import { fixtureResponse } from '../../../mocks/sessionHandlers';
import { gate, recordRequests } from '../../../test/authMocks';
import { renderRoute } from '../../../test/renderRoute';
import { server } from '../../../test/server';
import { createFakeAuthClient } from '../../../test/testAuthClient';
import { adminKeys, adminPaths } from '../api/adminApi';
import { adminRoleId } from '../api/adminContract';
import { DeactivateDialog, ResetPasswordDialog } from './AccountActionDialogs';
// Loaded up front, so the route's lazy import resolves at once.
import './PeoplePage';

const list = () => screen.getByRole('list', { name: 'Contas' });
const person = (name: RegExp) => within(list()).getByRole('button', { name });
const anaRow = () => person(/^Ana Souza/);
const ownRow = () => person(/^Bruno Lima/);
const carlaRow = () => person(/^Carla Mendes/);

async function openPeople(path = '/gestao/pessoas') {
  const user = userEvent.setup();
  const rendered = renderRoute(path, { session: 'admin' });
  await screen.findByRole('button', { name: /^Ana Souza/ });
  /** Opens the person's record and chooses `action` in it, which opens its confirmation over the record. */
  const choose = async (row: HTMLElement, action: string) => {
    await user.click(row);
    const record = screen.getAllByRole('dialog').at(-1);
    if (record === undefined) {
      throw new Error('The person dialog did not open');
    }
    await user.click(within(record).getByRole('button', { name: action }));
  };
  return { ...rendered, user, choose };
}

function addAccounts(count: number) {
  for (let index = 0; index < count; index += 1) {
    const number = String(index).padStart(2, '0');
    mockAccounts().push({
      id: `00000000-0000-4000-8000-0000000000${number}`,
      email: `pessoa${number}@example.com`,
      displayName: `Zeca ${number}`,
      status: 'active',
      mustChangePassword: false,
      passwordSet: true,
      roleIds: [],
      createdAt: '2026-11-20T12:00:00.000Z',
    });
  }
}

describe('/gestao/pessoas: access', () => {
  it('renders the not-found page for a non-admin, with no /admin request (criterion 25)', async () => {
    const adminRequests = recordRequests('/admin/*');
    renderRoute('/gestao/pessoas');

    const title = await screen.findByRole('heading', { level: 1, name: 'Página não encontrada' });
    await waitFor(() => {
      expect(title).toHaveFocus();
    });
    expect(adminRequests).toEqual([]);
  });

  it('heads the screen with «Pessoas» and a way back to the panel', async () => {
    renderRoute('/gestao/pessoas', { session: 'admin' });

    const title = await screen.findByRole('heading', { level: 1, name: 'Pessoas' });
    await waitFor(() => {
      expect(title).toHaveFocus();
    });
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Gestão' })).toHaveAttribute('href', '/gestao');
    expect(screen.queryByRole('navigation', { name: 'Gestão' })).not.toBeInTheDocument();
  });

  it('says «Sua conta não tem acesso à gestão.» on a 403 forbidden, with no retry', async () => {
    server.use(...adminHandlers({ admin: 'forbidden' }));
    renderRoute('/gestao/pessoas', { session: 'admin' });

    const messages = await screen.findAllByText('Sua conta não tem acesso à gestão.');
    expect(messages[0]).toHaveAttribute('role', 'alert');
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
  });
});

describe('/gestao/pessoas: the roles come first (H1)', () => {
  it('shows no table, «Nova pessoa» or row action until the roles arrive', async () => {
    const held = gate();
    server.use(
      http.get(adminPaths.roles, async () => {
        await held.opened;
      }),
    );
    const { queryClient } = renderRoute('/gestao/pessoas', { session: 'admin' });

    await waitFor(() => {
      expect(queryClient.getQueryData(adminKeys.accountsPage(null, 1))).toBeDefined();
    });
    expect(screen.getByText('Carregando contas…')).toHaveAttribute('role', 'status');
    expect(screen.queryByRole('list', { name: 'Contas' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nova pessoa' })).not.toBeInTheDocument();

    held.open();

    expect(await screen.findByRole('button', { name: /^Ana Souza/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nova pessoa' })).toBeInTheDocument();
    expect(screen.getByText('4 contas.')).toBeInTheDocument();
  });

  it('shows only the roles failure when they cannot be read, so no role set is ever sent from an empty list', async () => {
    const writes: string[] = [];
    server.use(
      http.get(adminPaths.roles, () => fixtureResponse(unavailable)),
      http.put('/admin/*', ({ request }) => {
        writes.push(request.url);
      }),
    );
    renderRoute('/gestao/pessoas', { session: 'admin' });

    expect(await screen.findByText('Não foi possível carregar os cargos.')).toHaveAttribute('role', 'alert');
    expect(screen.queryByRole('list', { name: 'Contas' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nova pessoa' })).not.toBeInTheDocument();
    expect(screen.queryByText('4 contas.')).not.toBeInTheDocument();
    expect(writes).toEqual([]);
  });

  it('moves focus to «Contas» before reading again, and hides the failure meanwhile (A2)', async () => {
    const user = userEvent.setup();
    const held = gate();
    let reads = 0;
    server.use(
      http.get(adminPaths.accounts, async () => {
        reads += 1;
        if (reads === 1) {
          return fixtureResponse(unavailable);
        }
        await held.opened;
        return undefined;
      }),
    );
    renderRoute('/gestao/pessoas', { session: 'admin' });

    const retry = await screen.findByRole('button', { name: 'Tentar novamente' });
    expect(retry).toHaveAccessibleDescription('Não foi possível carregar as contas.');
    await user.click(retry);

    expect(screen.getByRole('heading', { level: 2, name: 'Contas' })).toHaveFocus();
    await waitFor(() => {
      expect(screen.queryByText('Não foi possível carregar as contas.')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Carregando contas…')).toBeInTheDocument();

    held.open();

    expect(await screen.findByRole('button', { name: /^Ana Souza/ })).toBeInTheDocument();
  });
});

describe('/gestao/pessoas: the list', () => {
  it('shows status, pending change and roles as text, each row one button', async () => {
    await openPeople();

    expect(anaRow()).toHaveAccessibleName('Ana Souza ana.souza@example.com · Turma 2026 Ativa');
    expect(within(carlaRow()).getByText('Inativa')).toBeInTheDocument();
    const daniel = person(/^Sem nome/);
    expect(daniel).toHaveAccessibleName('Sem nome daniel.rocha@example.com Inativa');
    expect(ownRow()).toHaveAccessibleName(/^Bruno Lima \(você\)/);
    expect(within(list()).getAllByRole('button')).toHaveLength(4);
    expect(screen.getByText('4 contas.')).toBeInTheDocument();
    // One page only: no «Página 1 de 1».
    expect(screen.queryByRole('navigation', { name: 'Páginas de contas' })).not.toBeInTheDocument();
  });

  it('opens a person\'s record from the row, and «Cancelar» returns focus to it', async () => {
    const { user } = await openPeople();

    await user.click(anaRow());
    const record = screen.getByRole('dialog', { name: 'Ana Souza' });
    expect(record).toHaveAccessibleDescription(/ana\.souza@example\.com/);
    expect(within(record).getByRole('textbox', { name: 'Nome' })).toHaveFocus();
    expect(within(record).getByRole('checkbox', { name: 'Turma 2026' })).toBeChecked();
    const classes = within(record).getByRole('region', { name: 'Aulas ao vivo que vê' });
    expect(await within(classes).findByText(/^Conversa com especialistas/)).toBeInTheDocument();
    expect(within(classes).getByText('(aberta a todas)')).toBeInTheDocument();
    expect(within(classes).getByText(/^História e cultura/)).toBeInTheDocument();

    await user.click(within(record).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(anaRow()).toHaveFocus();
  });

  it('offers no «Redefinir senha» or «Desativar» on the own record, nor on another admin\'s (M6)', async () => {
    mockAccounts()
      .find((account) => account.displayName === 'Ana Souza')
      ?.roleIds.push(adminRoleId);
    const { user } = await openPeople();

    await user.click(ownRow());
    let record = screen.getByRole('dialog', { name: 'Bruno Lima' });
    expect(within(record).getByText('Sua conta: «Redefinir senha» e «Desativar» não se aplicam a ela.')).toBeInTheDocument();
    expect(within(record).queryByRole('button', { name: 'Desativar' })).not.toBeInTheDocument();
    await user.click(within(record).getByRole('button', { name: 'Cancelar' }));

    await user.click(anaRow());
    record = screen.getByRole('dialog', { name: 'Ana Souza' });
    expect(within(record).getByText('Conta de admin: «Redefinir senha» e «Desativar» não se aplicam a ela.')).toBeInTheDocument();
    expect(within(record).queryByRole('button', { name: 'Redefinir senha' })).not.toBeInTheDocument();
  });

  it('says an inactive account sees no class and offers «Reativar»', async () => {
    const { user } = await openPeople();

    await user.click(carlaRow());
    const record = screen.getByRole('dialog', { name: 'Carla Mendes' });
    expect(within(record).getByText('Conta inativa: não entra em nenhuma aula.')).toBeInTheDocument();
    expect(within(record).getByRole('button', { name: 'Reativar' })).toBeInTheDocument();
    expect(within(record).queryByRole('button', { name: 'Desativar' })).not.toBeInTheDocument();
  });

  it('searches through the address, keeps the term in the field, and clears it (criterion 25)', async () => {
    const { user, router } = await openPeople();
    const search = screen.getByRole('searchbox', { name: 'Buscar' });

    await user.type(search, 'a');
    await user.click(screen.getByRole('button', { name: 'Buscar' }));
    expect(search).toHaveAccessibleDescription(/Digite pelo menos 2 caracteres para buscar\./);
    expect(router.state.location.search).toBe('');

    await user.type(search, 'na');
    await user.click(screen.getByRole('button', { name: 'Buscar' }));

    expect(await screen.findByText('1 conta para «ana».')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?busca=ana');
    expect(search).toHaveValue('ana');

    await user.click(screen.getByRole('link', { name: 'Limpar busca' }));

    expect(await screen.findByText('4 contas.')).toBeInTheDocument();
    // The link went away with the term: focus is in the emptied field.
    expect(search).toHaveFocus();
    expect(search).toHaveValue('');
  });

  it('keeps focus in the field when Enter searches, and follows Back once the field is left (A1)', async () => {
    const { user, router } = await openPeople();
    const search = screen.getByRole('searchbox', { name: 'Buscar' });

    await user.type(search, 'ana{Enter}');

    expect(await screen.findByText('1 conta para «ana».')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?busca=ana');
    expect(screen.getByRole('searchbox', { name: 'Buscar' })).toBe(search);
    expect(search).toHaveFocus();
    expect(search).toHaveValue('ana');

    act(() => {
      search.blur();
    });
    await act(() => router.navigate(-1));

    expect(await screen.findByText('4 contas.')).toBeInTheDocument();
    expect(search).toHaveValue('');
  });

  it('says so when a search finds nobody', async () => {
    renderRoute('/gestao/pessoas?busca=ninguem', { session: 'admin' });

    expect(await screen.findByText('Nenhuma conta encontrada para «ninguem».')).toBeInTheDocument();
  });

  it('pages through the address, «Anterior» and «Próxima» only where they lead somewhere', async () => {
    addAccounts(30);
    const { user, router } = await openPeople();

    expect(screen.getByText('Página 1 de 2')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Anterior' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Próxima' }));

    expect(await screen.findByText('Página 2 de 2')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?pagina=2');
    expect(screen.queryByRole('link', { name: 'Próxima' })).not.toBeInTheDocument();
    // The link that was used went away, so focus is on the list's heading, which says the page.
    const heading = screen.getByRole('heading', { level: 2, name: 'Contas' });
    await waitFor(() => {
      expect(heading).toHaveFocus();
    });
    expect(heading).toHaveAccessibleDescription('Página 2 de 2');
  });
});

describe('/gestao/pessoas: actions', () => {
  it('creates a person by sending an invite, with no password on screen (criterion 25)', async () => {
    const { user, queryClient } = await openPeople();
    const creates = recordRequests(adminPaths.accounts);

    await user.click(screen.getByRole('button', { name: 'Nova pessoa' }));
    const form = screen.getByRole('dialog', { name: 'Nova pessoa' });
    expect(within(form).getByRole('textbox', { name: 'Nome' })).toHaveFocus();
    expect(within(form).getByRole('checkbox', { name: 'admin' })).toHaveAccessibleDescription('Dá acesso à Gestão.');
    await user.type(within(form).getByRole('textbox', { name: 'Nome' }), 'Elisa Prado');
    await user.type(within(form).getByRole('textbox', { name: 'E-mail' }), 'elisa.prado@example.com');
    await user.click(within(form).getByRole('checkbox', { name: 'Turma 2026' }));
    await user.click(within(form).getByRole('button', { name: 'Enviar convite' }));

    expect(await screen.findByText('Conta de Elisa Prado criada. Convite enviado para elisa.prado@example.com.')).toHaveAttribute(
      'role',
      'status',
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nova pessoa' })).toHaveFocus();
    await expect(creates.find((sent) => sent.method === 'POST')?.json()).resolves.toEqual({
      email: 'elisa.prado@example.com',
      displayName: 'Elisa Prado',
      roleIds: ['5c8e2f47-1a3b-4d6e-9f80-7b1c2d3e4f50'],
    });
    expect(mockMails().map(({ to, type }) => ({ to, type }))).toEqual([{ to: 'elisa.prado@example.com', type: 'invite' }]);
    // The invite's token is the person's alone: it never reaches the screen or the caches.
    const token = mockMails()[0]?.tokenHash ?? 'missing';
    const cached = JSON.stringify([
      queryClient.getQueryCache().getAll().map((query) => query.state),
      queryClient.getMutationCache().getAll().map((mutation) => mutation.state),
    ]);
    expect(cached).not.toContain(token);
    expect(document.body.textContent).not.toContain(token);
    const row = await screen.findByRole('button', { name: /^Elisa Prado/ });
    expect(within(row).getByText('Troca de senha pendente')).toBeInTheDocument();
  });

  it('reads «Enviando…» while the invite goes out', async () => {
    const { user } = await openPeople();
    const held = gate();
    server.use(
      http.post(adminPaths.accounts, async () => {
        await held.opened;
      }),
    );

    await user.click(screen.getByRole('button', { name: 'Nova pessoa' }));
    const form = screen.getByRole('dialog', { name: 'Nova pessoa' });
    await user.type(within(form).getByRole('textbox', { name: 'Nome' }), 'Elisa Prado');
    await user.type(within(form).getByRole('textbox', { name: 'E-mail' }), 'elisa.prado@example.com');
    await user.click(within(form).getByRole('button', { name: 'Enviar convite' }));

    expect(await within(form).findByRole('button', { name: 'Enviando…' })).toBeInTheDocument();
    held.open();
    expect(await screen.findByText(/^Conta de Elisa Prado criada\./)).toBeInTheDocument();
  });

  it('resets a password by e-mail and returns focus to the row', async () => {
    const { user, choose } = await openPeople();
    const button = anaRow();

    await choose(anaRow(), 'Redefinir senha');
    const confirm = screen.getByRole('dialog', { name: 'Redefinir a senha de Ana Souza?' });
    expect(confirm).toHaveAccessibleDescription(
      'A senha atual deixa de valer e as sessões abertas da pessoa terminam. Ela recebe em ana.souza@example.com um link para criar uma nova senha.',
    );
    await user.click(within(confirm).getByRole('button', { name: 'Redefinir senha' }));

    expect(await screen.findByText('E-mail para criar uma nova senha enviado para ana.souza@example.com.')).toHaveAttribute(
      'role',
      'status',
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
    expect(mockMails().map(({ to, type }) => ({ to, type }))).toEqual([{ to: 'ana.souza@example.com', type: 'recovery' }]);
    expect(await within(anaRow()).findByText('Troca de senha pendente')).toBeInTheDocument();
  });

  it('refuses to reset an inactive account, asking to reactivate it first', async () => {
    const { user, choose } = await openPeople();

    await choose(carlaRow(), 'Redefinir senha');
    const confirm = screen.getByRole('dialog', { name: 'Redefinir a senha de Carla Mendes?' });
    await user.click(within(confirm).getByRole('button', { name: 'Redefinir senha' }));

    expect(await within(confirm).findByText('Esta conta está desativada: reative a conta antes de redefinir a senha.')).toBeInTheDocument();
    expect(mockMails()).toEqual([]);
  });

  it('deactivates after a confirmation, with focus back on the row, whose record now offers «Reativar»', async () => {
    const { user, choose } = await openPeople();
    const button = anaRow();

    await choose(anaRow(), 'Desativar');
    await user.click(within(screen.getByRole('dialog', { name: 'Desativar a conta de Ana Souza?' })).getByRole('button', { name: 'Desativar' }));

    expect(await screen.findByText('Conta de Ana Souza desativada.')).toHaveAttribute('role', 'status');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
    expect(await within(anaRow()).findByText('Inativa')).toBeInTheDocument();

    await user.keyboard('{Enter}');
    expect(within(screen.getByRole('dialog', { name: 'Ana Souza' })).getByRole('button', { name: 'Reativar' })).toBeInTheDocument();
  });

  it('confirms «Desativar» and «Redefinir senha» on a danger button and «Reativar» on a primary one, focus back on the record\'s button after «Cancelar» (owner, P1)', async () => {
    const { user, choose } = await openPeople();
    const confirmButton = async (row: HTMLElement, action: string, dialogName: string) => {
      await choose(row, action);
      const dialog = screen.getByRole('dialog', { name: dialogName });
      expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toHaveFocus();
      const confirm = within(dialog).getByRole('button', { name: action });
      await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
      expect(screen.queryByRole('dialog', { name: dialogName })).not.toBeInTheDocument();
      const record = screen.getByRole('dialog');
      const opener = within(record).getByRole('button', { name: action });
      expect(opener).toHaveFocus();
      const openerClasses = opener.className;
      await user.click(within(record).getByRole('button', { name: 'Cancelar' }));
      return [openerClasses, confirm.className];
    };

    const [deactivate, deactivateConfirm] = await confirmButton(anaRow(), 'Desativar', 'Desativar a conta de Ana Souza?');
    expect(deactivate).toContain(buttonClasses('danger'));
    expect(deactivateConfirm).toContain(buttonClasses('danger'));
    const [reset, resetConfirm] = await confirmButton(anaRow(), 'Redefinir senha', 'Redefinir a senha de Ana Souza?');
    expect(reset).toContain(buttonClasses('danger'));
    expect(resetConfirm).toContain(buttonClasses('danger'));
    const [reactivate, reactivateConfirm] = await confirmButton(carlaRow(), 'Reativar', 'Reativar a conta de Carla Mendes?');
    expect(reactivate).toContain(buttonClasses('secondary'));
    expect(reactivateConfirm).toContain(buttonClasses('primary'));
  });

  it('still words the server\'s own-account refusal, should a deactivation reach it', async () => {
    const user = userEvent.setup();
    connectSession(createFakeAuthClient('admin'));
    const bruno = mockAccounts().find((account) => account.id === brunoId);
    if (bruno === undefined) {
      throw new Error('Bruno is missing from the mock directory');
    }
    render(
      <QueryClientProvider client={new QueryClient()}>
        <DeactivateDialog account={bruno} onDone={vi.fn()} onCancel={vi.fn()} />
      </QueryClientProvider>,
    );

    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Desativar' }));

    expect(await within(screen.getByRole('dialog')).findByText('Você não pode desativar a sua própria conta.')).toBeInTheDocument();
  });

  it.each([
    ['Desativar', 'Não é possível desativar outra conta de admin.'],
    ['Redefinir senha', 'Não é possível redefinir a senha de outra conta de admin.'],
  ])('still words «%s» refused on another admin (409 target-is-admin)', async (action, message) => {
    const user = userEvent.setup();
    connectSession(createFakeAuthClient('admin'));
    const ana = mockAccounts().find((account) => account.displayName === 'Ana Souza');
    if (ana === undefined) {
      throw new Error('Ana is missing from the mock directory');
    }
    ana.roleIds.push(adminRoleId);
    render(
      <QueryClientProvider client={new QueryClient()}>
        {action === 'Desativar' ? (
          <DeactivateDialog account={ana} onDone={vi.fn()} onCancel={vi.fn()} />
        ) : (
          <ResetPasswordDialog account={ana} onSent={vi.fn()} onCancel={vi.fn()} />
        )}
      </QueryClientProvider>,
    );

    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: action }));

    expect(await within(screen.getByRole('dialog')).findByText(message)).toBeInTheDocument();
  });

  it('says in pt-BR that the admin role cannot be taken from another admin (409 target-is-admin)', async () => {
    mockAccounts()
      .find((account) => account.displayName === 'Ana Souza')
      ?.roleIds.push(adminRoleId);
    const { user } = await openPeople();

    await user.click(anaRow());
    const dialog = screen.getByRole('dialog', { name: 'Ana Souza' });
    await user.click(within(dialog).getByRole('checkbox', { name: 'admin' }));
    await user.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    expect(
      await within(dialog).findByText('Não é possível tirar o cargo admin de outra conta de admin.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('checkbox', { name: 'admin' })).not.toBeChecked();
  });

  it('renames, with the note about the next hour, and checks the name first', async () => {
    const { user } = await openPeople();

    await user.click(anaRow());
    const dialog = screen.getByRole('dialog', { name: 'Ana Souza' });
    const field = within(dialog).getByRole('textbox', { name: 'Nome' });
    expect(field).toHaveAccessibleDescription('O novo nome aparece para a pessoa em até 1 hora.');

    await user.clear(field);
    await user.type(field, 'Ana​Lima');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));
    expect(field).toHaveAccessibleDescription(/caracteres invisíveis/);

    await user.clear(field);
    await user.type(field, 'Ana Lima');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    expect(await screen.findByText('Alterações de Ana Lima salvas.')).toBeInTheDocument();
    // The same row keeps focus and now names the new name.
    const renamed = person(/^Ana Lima/);
    expect(renamed).toHaveFocus();
    expect(renamed).toHaveAccessibleName('Ana Lima ana.souza@example.com · Turma 2026 Ativa');
  });

  it('warns on the own roles that leaving «admin» loses «Gestão» (M11)', async () => {
    const { user } = await openPeople();

    await user.click(ownRow());
    const dialog = screen.getByRole('dialog', { name: 'Bruno Lima' });

    expect(within(dialog).getByRole('checkbox', { name: 'admin' })).toHaveAccessibleDescription(
      'Sem este cargo, você perde o acesso à Gestão.',
    );
  });

  it('refetches and says so when the roles changed meanwhile (409 stale, criterion 25)', async () => {
    const { user } = await openPeople();
    const roleWrites = recordRequests(`${adminPaths.accounts}/:id/roles`);

    await user.click(anaRow());
    const dialog = screen.getByRole('dialog', { name: 'Ana Souza' });
    expect(within(dialog).getByRole('group', { name: 'Cargos' })).toBeInTheDocument();
    expect(within(dialog).getByRole('checkbox', { name: 'admin' })).toHaveAccessibleDescription('Dá acesso à Gestão.');
    // Another admin gives Ana «Mentoria» while this dialog is open.
    const ana = mockAccounts().find((account) => account.displayName === 'Ana Souza');
    ana?.roleIds.push('a7d3e9b1-4c2f-4a8e-b5d6-0e1f2a3b4c5d');

    await user.click(within(dialog).getByRole('checkbox', { name: 'Turma 2026' }));
    await user.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    expect(await within(dialog).findByText('Os cargos mudaram enquanto você editava. Confira e salve de novo.')).toBeInTheDocument();
    expect(within(dialog).getByRole('checkbox', { name: 'Mentoria' })).toBeChecked();
    expect(within(dialog).getByRole('checkbox', { name: 'Turma 2026' })).toBeChecked();
    await expect(roleWrites[0]?.json()).resolves.toEqual({
      roleIds: [],
      expectedRoleIds: ['5c8e2f47-1a3b-4d6e-9f80-7b1c2d3e4f50'],
    });

    // Saving the current set again changes nothing: one box, then «Salvar alterações».
    await user.click(within(dialog).getByRole('checkbox', { name: 'Mentoria' }));
    await user.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    expect(await screen.findByText('Alterações de Ana Souza salvas.')).toBeInTheDocument();
    expect(mockAccounts().find((account) => account.displayName === 'Ana Souza')?.roleIds).toEqual(['5c8e2f47-1a3b-4d6e-9f80-7b1c2d3e4f50']);
  });

  it('sends nothing but the staff routes it needs', async () => {
    const seen: string[] = [];
    server.use(
      http.all('/admin/*', ({ request }) => {
        seen.push(`${request.method} ${new URL(request.url).pathname}`);
      }),
    );
    await openPeople();

    expect([...new Set(seen)].sort()).toEqual([
      'GET /admin/accounts',
      // The menu's count of beta reports waiting for triage, on «Gestão».
      'GET /admin/beta/summary',
      'GET /admin/live-classes',
      'GET /admin/me',
      'GET /admin/roles',
      // The second factor gate (contracts/second-factor/v1/) reads the session's level first.
      'GET /admin/second-factor',
    ]);
  });
});
