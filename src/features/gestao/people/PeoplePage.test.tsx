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
import { DeactivateDialog } from './AccountActionDialogs';
// Loaded up front, so the route's lazy import resolves at once.
import './PeoplePage';

const anaRow = () => screen.getByRole('row', { name: /^Ana Souza/ });
const ownRow = () => screen.getByRole('row', { name: /^Bruno Lima/ });
const carlaRow = () => screen.getByRole('row', { name: /^Carla Mendes/ });
const manage = (row: HTMLElement) => within(row).getByRole('button', { name: /^Gerenciar/ });

async function openPeople(path = '/gestao/pessoas') {
  const user = userEvent.setup();
  const rendered = renderRoute(path, { session: 'admin' });
  await screen.findByRole('row', { name: /^Ana Souza/ });
  /** Opens the row's «Gerenciar» and chooses `action` in its menu. */
  const choose = async (row: HTMLElement, action: string) => {
    await user.click(manage(row));
    await user.click(within(row).getByRole('menuitem', { name: action }));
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

  it('leads /gestao to «Pessoas», marked as the current section', async () => {
    const { router } = renderRoute('/gestao', { session: 'admin' });

    const title = await screen.findByRole('heading', { level: 1, name: 'Pessoas' });
    await waitFor(() => {
      expect(title).toHaveFocus();
    });
    expect(router.state.location.pathname).toBe('/gestao/pessoas');
    const nav = screen.getByRole('navigation', { name: 'Gestão' });
    expect(within(nav).getByRole('link', { name: 'Pessoas' })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('link', { name: 'Cargos' })).not.toHaveAttribute('aria-current');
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
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nova pessoa' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Gerenciar/ })).not.toBeInTheDocument();

    held.open();

    expect(await screen.findByRole('row', { name: /^Ana Souza/ })).toBeInTheDocument();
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
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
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

    expect(await screen.findByRole('row', { name: /^Ana Souza/ })).toBeInTheDocument();
  });
});

describe('/gestao/pessoas: the list', () => {
  it('shows status, pending change and roles as text', async () => {
    const { user } = await openPeople();

    expect(within(anaRow()).getByText('Ativa')).toBeInTheDocument();
    expect(within(anaRow()).getByText('Turma 2026')).toBeInTheDocument();
    const carla = carlaRow();
    expect(within(carla).getByText('Inativa')).toBeInTheDocument();
    await user.click(manage(carla));
    expect(within(carla).getByRole('menuitem', { name: 'Reativar' })).toBeInTheDocument();
    const daniel = screen.getByRole('row', { name: /^Sem nome/ });
    expect(within(daniel).getByText('daniel.rocha@example.com')).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /^Bruno Lima \(você\)/ })).toBeInTheDocument();
    expect(screen.getByText('4 contas.')).toBeInTheDocument();
    // One page only: no «Página 1 de 1».
    expect(screen.queryByRole('navigation', { name: 'Páginas de contas' })).not.toBeInTheDocument();
  });

  it('names each row\'s one «Gerenciar» by the name and e-mail, or the e-mail alone (B5, owner P2)', async () => {
    await openPeople();

    expect(within(anaRow()).getAllByRole('button')).toEqual([manage(anaRow())]);
    expect(manage(anaRow())).toHaveAccessibleName('Gerenciar Ana Souza ana.souza@example.com');
    const daniel = screen.getByRole('row', { name: /^Sem nome/ });
    expect(manage(daniel)).toHaveAccessibleName('Gerenciar daniel.rocha@example.com');
  });

  it('marks the own row «Sua conta», with no «Desativar» or «Redefinir senha» in its menu (M6)', async () => {
    const { user } = await openPeople();

    expect(within(ownRow()).getByText('Sua conta')).toBeInTheDocument();
    expect(manage(ownRow())).toHaveAccessibleDescription('Sua conta');
    await user.click(manage(ownRow()));
    expect(within(ownRow()).getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Editar nome', 'Editar cargos']);
  });

  it('opens «Gerenciar» from the keyboard, moves with the arrows, and Escape returns focus to it', async () => {
    const { user } = await openPeople();
    const button = manage(anaRow());

    button.focus();
    await user.keyboard('{ArrowDown}');
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(within(anaRow()).getByRole('menuitem', { name: 'Editar nome' })).toHaveFocus();

    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(within(anaRow()).getByRole('menuitem', { name: 'Desativar' })).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(within(anaRow()).queryByRole('menu')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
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
    const row = await screen.findByRole('row', { name: /^Elisa Prado/ });
    expect(within(row).getByText('Senha pendente')).toBeInTheDocument();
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

  it('resets a password by e-mail and returns focus to the row\'s «Gerenciar»', async () => {
    const { user, choose } = await openPeople();
    const button = manage(anaRow());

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
    const row = await screen.findByRole('row', { name: /^Ana Souza/ });
    expect(await within(row).findByText('Senha pendente')).toBeInTheDocument();
  });

  it('refuses to reset an inactive account, asking to reactivate it first', async () => {
    const { user, choose } = await openPeople();

    await choose(carlaRow(), 'Redefinir senha');
    const confirm = screen.getByRole('dialog', { name: 'Redefinir a senha de Carla Mendes?' });
    await user.click(within(confirm).getByRole('button', { name: 'Redefinir senha' }));

    expect(await within(confirm).findByText('Esta conta está desativada: reative a conta antes de redefinir a senha.')).toBeInTheDocument();
    expect(mockMails()).toEqual([]);
  });

  it('deactivates after a confirmation, with focus back on the row\'s «Gerenciar», whose menu now offers «Reativar»', async () => {
    const { user, choose } = await openPeople();
    const button = manage(anaRow());

    await choose(anaRow(), 'Desativar');
    await user.click(within(screen.getByRole('dialog', { name: 'Desativar a conta de Ana Souza?' })).getByRole('button', { name: 'Desativar' }));

    expect(await screen.findByText('Conta de Ana Souza desativada.')).toHaveAttribute('role', 'status');
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(within(anaRow()).getByText('Inativa')).toBeInTheDocument();

    await user.keyboard('{Enter}');
    expect(within(anaRow()).getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Editar nome',
      'Editar cargos',
      'Reativar',
      'Redefinir senha',
    ]);
  });

  it('confirms «Desativar» and «Redefinir senha» on a danger button and «Reativar» on a primary one, focus back on «Gerenciar» after «Cancelar» (owner, P1)', async () => {
    const { user, choose } = await openPeople();
    const confirmButton = async (row: HTMLElement, action: string, dialogName: string) => {
      await choose(row, action);
      const dialog = screen.getByRole('dialog', { name: dialogName });
      expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toHaveFocus();
      const confirm = within(dialog).getByRole('button', { name: action });
      await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(manage(row)).toHaveFocus();
      return confirm.className;
    };

    expect(await confirmButton(anaRow(), 'Desativar', 'Desativar a conta de Ana Souza?')).toContain(buttonClasses('danger'));
    expect(await confirmButton(anaRow(), 'Redefinir senha', 'Redefinir a senha de Ana Souza?')).toContain(
      buttonClasses('danger'),
    );
    expect(await confirmButton(carlaRow(), 'Reativar', 'Reativar a conta de Carla Mendes?')).toContain(
      buttonClasses('primary'),
    );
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
    ['Desativar', 'Desativar a conta de Ana Souza?', 'Desativar', 'Não é possível desativar outra conta de admin.'],
    [
      'Redefinir senha',
      'Redefinir a senha de Ana Souza?',
      'Redefinir senha',
      'Não é possível redefinir a senha de outra conta de admin.',
    ],
  ])('says in pt-BR that «%s» cannot target another admin (409 target-is-admin)', async (action, title, confirm, message) => {
    mockAccounts()
      .find((account) => account.displayName === 'Ana Souza')
      ?.roleIds.push(adminRoleId);
    const { user, choose } = await openPeople();

    await choose(anaRow(), action);
    const dialog = screen.getByRole('dialog', { name: title });
    await user.click(within(dialog).getByRole('button', { name: confirm }));

    expect(await within(dialog).findByText(message)).toBeInTheDocument();
    expect(within(anaRow()).queryByText('Inativa')).not.toBeInTheDocument();
  });

  it('says in pt-BR that the admin role cannot be taken from another admin (409 target-is-admin)', async () => {
    mockAccounts()
      .find((account) => account.displayName === 'Ana Souza')
      ?.roleIds.push(adminRoleId);
    const { user, choose } = await openPeople();

    await choose(anaRow(), 'Editar cargos');
    const dialog = screen.getByRole('dialog', { name: 'Editar cargos de Ana Souza' });
    await user.click(within(dialog).getByRole('checkbox', { name: 'admin' }));
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));

    expect(
      await within(dialog).findByText('Não é possível tirar o cargo admin de outra conta de admin.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('checkbox', { name: 'admin' })).not.toBeChecked();
  });

  it('renames, with the note about the next hour, and checks the name first', async () => {
    const { user, choose } = await openPeople();

    await choose(anaRow(), 'Editar nome');
    const dialog = screen.getByRole('dialog', { name: 'Editar nome de Ana Souza' });
    const field = within(dialog).getByRole('textbox', { name: 'Nome' });
    expect(field).toHaveAccessibleDescription('O novo nome aparece para a pessoa em até 1 hora.');

    await user.clear(field);
    await user.type(field, 'Ana​Lima');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(field).toHaveAccessibleDescription(/caracteres invisíveis/);

    await user.clear(field);
    await user.type(field, 'Ana Lima');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Nome atualizado: Ana Lima.')).toBeInTheDocument();
    // The same «Gerenciar» keeps focus and now names the new name.
    const renamed = manage(screen.getByRole('row', { name: /^Ana Lima/ }));
    expect(renamed).toHaveFocus();
    expect(renamed).toHaveAccessibleName('Gerenciar Ana Lima ana.souza@example.com');
  });

  it('warns on the own roles that leaving «admin» loses «Gestão» (M11)', async () => {
    const { choose } = await openPeople();

    await choose(ownRow(), 'Editar cargos');
    const dialog = screen.getByRole('dialog', { name: 'Editar cargos de Bruno Lima' });

    expect(within(dialog).getByRole('checkbox', { name: 'admin' })).toHaveAccessibleDescription(
      'Sem este cargo, você perde o acesso à Gestão.',
    );
  });

  it('refetches and says so when the roles changed meanwhile (409 stale, criterion 25)', async () => {
    const { user, choose } = await openPeople();
    const roleWrites = recordRequests(`${adminPaths.accounts}/:id/roles`);

    await choose(anaRow(), 'Editar cargos');
    const dialog = screen.getByRole('dialog', { name: 'Editar cargos de Ana Souza' });
    expect(within(dialog).getByRole('group', { name: 'Cargos' })).toBeInTheDocument();
    expect(within(dialog).getByRole('checkbox', { name: 'admin' })).toHaveAccessibleDescription('Dá acesso à Gestão.');
    // Another admin gives Ana «Mentoria» while this dialog is open.
    const ana = mockAccounts().find((account) => account.displayName === 'Ana Souza');
    ana?.roleIds.push('a7d3e9b1-4c2f-4a8e-b5d6-0e1f2a3b4c5d');

    await user.click(within(dialog).getByRole('checkbox', { name: 'Turma 2026' }));
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));

    expect(await within(dialog).findByText('Os cargos mudaram enquanto você editava. Confira e salve de novo.')).toBeInTheDocument();
    expect(within(dialog).getByRole('checkbox', { name: 'Mentoria' })).toBeChecked();
    expect(within(dialog).getByRole('checkbox', { name: 'Turma 2026' })).toBeChecked();
    await expect(roleWrites[0]?.json()).resolves.toEqual({
      roleIds: [],
      expectedRoleIds: ['5c8e2f47-1a3b-4d6e-9f80-7b1c2d3e4f50'],
    });

    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Cargos de Ana Souza salvos.')).toBeInTheDocument();
  });

  it('sends nothing but the staff routes it needs', async () => {
    const seen: string[] = [];
    server.use(
      http.all('/admin/*', ({ request }) => {
        seen.push(`${request.method} ${new URL(request.url).pathname}`);
      }),
    );
    await openPeople();

    expect([...new Set(seen)].sort()).toEqual(['GET /admin/accounts', 'GET /admin/roles']);
  });
});
