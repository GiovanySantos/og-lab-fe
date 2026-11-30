import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import { adminHandlers } from '../../../mocks/adminHandlers';
import { mockAccounts } from '../../../mocks/mockDirectory';
import { recordRequests } from '../../../test/authMocks';
import { renderRoute } from '../../../test/renderRoute';
import { server } from '../../../test/server';
import { adminPaths } from '../api/adminApi';
// Loaded up front, so the route's lazy import resolves at once.
import './PeoplePage';

const anaRow = () => screen.getByRole('row', { name: /^Ana Souza/ });

async function openPeople(path = '/gestao/pessoas') {
  const user = userEvent.setup();
  const rendered = renderRoute(path, { session: 'admin' });
  await screen.findByRole('row', { name: /^Ana Souza/ });
  return { ...rendered, user };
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

    expect(await screen.findByRole('heading', { level: 1, name: 'Pessoas' })).toHaveFocus();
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

describe('/gestao/pessoas: the list', () => {
  it('shows status, pending change and roles as text', async () => {
    await openPeople();

    expect(within(anaRow()).getByText('Ativa')).toBeInTheDocument();
    expect(within(anaRow()).getByText('Turma 2026')).toBeInTheDocument();
    const carla = screen.getByRole('row', { name: /^Carla Mendes/ });
    expect(within(carla).getByText('Inativa')).toBeInTheDocument();
    expect(within(carla).getByRole('button', { name: 'Reativar' })).toBeInTheDocument();
    const daniel = screen.getByRole('row', { name: /^Sem nome/ });
    expect(within(daniel).getByText('daniel.rocha@example.com')).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /^Bruno Lima \(você\)/ })).toBeInTheDocument();
    expect(screen.getByText('4 contas.')).toBeInTheDocument();
    expect(within(anaRow()).getByRole('button', { name: 'Editar nome' })).toHaveAccessibleDescription('Ana Souza');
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
    expect(screen.getByRole('searchbox', { name: 'Buscar' })).toHaveValue('ana');

    await user.click(screen.getByRole('link', { name: 'Limpar busca' }));
    expect(await screen.findByText('4 contas.')).toBeInTheDocument();
  });

  it('says so when a search finds nobody', async () => {
    await openPeople();
    renderRoute('/gestao/pessoas?busca=ninguem', { session: 'admin' });

    expect(await screen.findByText('Nenhuma pessoa encontrada para «ninguem».')).toBeInTheDocument();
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
    // The link that was used went away, so focus is on the list's heading.
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 2, name: 'Contas' })).toHaveFocus();
    });
  });
});

describe('/gestao/pessoas: actions', () => {
  it('creates a person and shows the temporary password once, then forgets it (criterion 25)', async () => {
    const { user, queryClient } = await openPeople();
    const creates = recordRequests(adminPaths.accounts);

    await user.click(screen.getByRole('button', { name: 'Nova pessoa' }));
    const form = screen.getByRole('dialog', { name: 'Nova pessoa' });
    expect(within(form).getByRole('textbox', { name: 'Nome' })).toHaveFocus();
    await user.type(within(form).getByRole('textbox', { name: 'Nome' }), 'Elisa Prado');
    await user.type(within(form).getByRole('textbox', { name: 'E-mail' }), 'elisa.prado@example.com');
    await user.click(within(form).getByRole('checkbox', { name: 'Turma 2026' }));
    await user.click(within(form).getByRole('button', { name: 'Criar conta' }));

    const shown = await screen.findByRole('dialog', { name: 'Senha temporária de Elisa Prado' });
    expect(shown).toHaveAccessibleDescription(
      'Esta senha aparece só agora. Entregue à pessoa pelo canal combinado; no primeiro acesso ela cria uma senha própria. Vale por 7 dias.',
    );
    const password = within(shown).getByText(/^[A-HJ-NP-Za-km-z2-9]{16}$/).textContent;
    await expect(creates.find((sent) => sent.method === 'POST')?.json()).resolves.toEqual({
      email: 'elisa.prado@example.com',
      displayName: 'Elisa Prado',
      roleIds: ['5c8e2f47-1a3b-4d6e-9f80-7b1c2d3e4f50'],
    });

    await user.click(within(shown).getByRole('button', { name: 'Copiar senha' }));
    expect(within(shown).getByRole('status')).toHaveTextContent('Senha copiada.');
    await expect(navigator.clipboard.readText()).resolves.toBe(password);

    await user.click(within(shown).getByRole('button', { name: 'Fechar' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nova pessoa' })).toHaveFocus();
    expect(document.body.textContent).not.toContain(password);
    const cached = JSON.stringify([
      queryClient.getQueryCache().getAll().map((query) => query.state),
      queryClient.getMutationCache().getAll().map((mutation) => mutation.state),
    ]);
    expect(cached).not.toContain(password);
    expect(await screen.findByRole('row', { name: /^Elisa Prado/ })).toBeInTheDocument();
  });

  it('resets an inactive account, saying it stays deactivated', async () => {
    const { user } = await openPeople();
    const carla = screen.getByRole('row', { name: /^Carla Mendes/ });

    await user.click(within(carla).getByRole('button', { name: 'Redefinir senha' }));
    const confirm = screen.getByRole('dialog', { name: 'Redefinir a senha de Carla Mendes?' });
    expect(confirm).toHaveAccessibleDescription(/A conta continua desativada\.$/);
    await user.click(within(confirm).getByRole('button', { name: 'Redefinir senha' }));

    const shown = await screen.findByRole('dialog', { name: 'Senha temporária de Carla Mendes' });
    expect(within(shown).getByText('A conta continua desativada: a pessoa só consegue entrar depois de «Reativar».')).toBeInTheDocument();
    await user.click(within(shown).getByRole('button', { name: 'Fechar' }));

    const row = await screen.findByRole('row', { name: /^Carla Mendes/ });
    expect(within(row).getByText('Inativa')).toBeInTheDocument();
    expect(await within(row).findByText('Troca de senha pendente')).toBeInTheDocument();
  });

  it('deactivates after a confirmation, keeping focus on the row\'s button, which now reads «Reativar»', async () => {
    const { user } = await openPeople();
    const deactivate = within(anaRow()).getByRole('button', { name: 'Desativar' });

    await user.click(deactivate);
    await user.click(within(screen.getByRole('dialog', { name: 'Desativar a conta de Ana Souza?' })).getByRole('button', { name: 'Desativar' }));

    expect(await screen.findByText('Conta de Ana Souza desativada.')).toHaveAttribute('role', 'status');
    expect(deactivate).toHaveTextContent('Reativar');
    expect(deactivate).toHaveFocus();
    expect(within(anaRow()).getByText('Inativa')).toBeInTheDocument();
  });

  it('says «Você não pode desativar a sua própria conta.» on the self refusal', async () => {
    const { user } = await openPeople();
    const own = screen.getByRole('row', { name: /^Bruno Lima/ });

    await user.click(within(own).getByRole('button', { name: 'Desativar' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Desativar' }));

    expect(await within(screen.getByRole('dialog')).findByText('Você não pode desativar a sua própria conta.')).toBeInTheDocument();
  });

  it('renames, with the note about the next hour, and checks the name first', async () => {
    const { user } = await openPeople();

    await user.click(within(anaRow()).getByRole('button', { name: 'Editar nome' }));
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
    expect(screen.getByRole('row', { name: /^Ana Lima/ })).toBeInTheDocument();
  });

  it('refetches and says so when the roles changed meanwhile (409 stale, criterion 25)', async () => {
    const { user } = await openPeople();
    const roleWrites = recordRequests(`${adminPaths.accounts}/:id/roles`);

    await user.click(within(anaRow()).getByRole('button', { name: 'Cargos' }));
    const dialog = screen.getByRole('dialog', { name: 'Cargos de Ana Souza' });
    expect(within(dialog).getByRole('group', { name: 'Cargos' })).toBeInTheDocument();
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
