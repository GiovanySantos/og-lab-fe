import { onlineManager } from '@tanstack/react-query';
import { createEvent, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';

import unavailable from '../../../../contracts/admin/v1/unavailable.json';
import { buttonClasses } from '../../../components/buttonClasses';
import { mockLiveClasses } from '../../../mocks/mockDirectory';
import { fixtureResponse } from '../../../mocks/sessionHandlers';
import { gate } from '../../../test/authMocks';
import { renderRoute } from '../../../test/renderRoute';
import { server } from '../../../test/server';
import { adminPaths } from '../api/adminApi';
// Loaded up front, so the route's lazy import resolves at once.
import './RolesPage';
import { expectFocusedPageTitle } from '../../../test/pageTitle';

const mentoriaId = 'a7d3e9b1-4c2f-4a8e-b5d6-0e1f2a3b4c5d';

async function openRoles() {
  const user = userEvent.setup();
  const rendered = renderRoute('/gestao/cargos', { session: 'admin' });
  await screen.findByRole('row', { name: /^Turma 2026/ });
  return { ...rendered, user };
}

const row = (name: RegExp) => screen.getByRole('row', { name });

/** Another admin leaves «Mentoria» as the only role of «Genética e pesquisa». */
function guardGeneticsWithMentoria() {
  const genetics = mockLiveClasses().find((liveClass) => liveClass.id === 'lvc_3x6z9y');
  if (genetics !== undefined) {
    genetics.roleIds = [mentoriaId];
  }
}

describe('/gestao/cargos', () => {
  it('lists each role with its counts; admin is «Cargo do sistema», with no action', async () => {
    await openRoles();

    await expectFocusedPageTitle('Cargos');
    expect(screen.getByRole('heading', { level: 2, name: 'Cargos cadastrados' })).toBeInTheDocument();
    expect(screen.getByText('3 cargos.')).toHaveAttribute('role', 'status');
    const admin = row(/^admin/);
    expect(within(admin).getByText('Cargo do sistema')).toBeInTheDocument();
    expect(within(admin).queryByRole('button')).not.toBeInTheDocument();
    expect(within(row(/^Turma 2026/)).getAllByRole('cell').map((cell) => cell.textContent)).toEqual([
      '1',
      '2',
      'RenomearExcluir',
    ]);
  });

  it('draws «Excluir» in danger, on the row and on the confirm button, and leaves «Renomear» secondary (owner, P1)', async () => {
    const { user } = await openRoles();
    const mentoria = row(/^Mentoria/);

    expect(within(mentoria).getByRole('button', { name: 'Renomear' }).className).toContain(buttonClasses('secondary'));
    const remove = within(mentoria).getByRole('button', { name: 'Excluir' });
    expect(remove.className).toContain(buttonClasses('danger'));
    expect(remove).toHaveAccessibleDescription('Mentoria');

    await user.click(remove);
    const dialog = screen.getByRole('dialog', { name: 'Excluir o cargo Mentoria?' });
    expect(within(dialog).getByRole('button', { name: 'Excluir' }).className).toContain(buttonClasses('danger'));
    expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toHaveFocus();

    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(remove).toHaveFocus();
  });

  it('moves focus to the list\'s heading before reading the roles again (A2)', async () => {
    const user = userEvent.setup();
    server.use(http.get(adminPaths.roles, () => fixtureResponse(unavailable), { once: true }));
    renderRoute('/gestao/cargos', { session: 'admin' });

    const retry = await screen.findByRole('button', { name: 'Tentar novamente' });
    await user.click(retry);

    expect(screen.getByRole('heading', { level: 2, name: 'Cargos cadastrados' })).toHaveFocus();
    expect(await screen.findByRole('row', { name: /^Turma 2026/ })).toBeInTheDocument();
    expect(screen.queryByText('Não foi possível carregar os cargos.')).not.toBeInTheDocument();
  });

  it('confirms a deletion with its impact, then removes the role and keeps focus on the page', async () => {
    const { user } = await openRoles();

    await user.click(within(row(/^Mentoria/)).getByRole('button', { name: 'Excluir' }));
    const dialog = screen.getByRole('dialog', { name: 'Excluir o cargo Mentoria?' });
    expect(dialog).toHaveAccessibleDescription('Nenhuma pessoa perde este cargo e 1 aula ao vivo deixa de exigi-lo.');

    await user.click(within(dialog).getByRole('button', { name: 'Excluir' }));

    expect(await screen.findByText('Cargo Mentoria excluído.')).toBeInTheDocument();
    expect(screen.queryByRole('row', { name: /^Mentoria/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Novo cargo' })).toHaveFocus();
    expect(await screen.findByText('2 cargos.')).toBeInTheDocument();
  });

  it('refuses before any request a deletion that would open a live class, naming it', async () => {
    const { user } = await openRoles();

    await user.click(within(row(/^Turma 2026/)).getByRole('button', { name: 'Excluir' }));

    const dialog = await screen.findByRole('dialog', { name: 'Não é possível excluir o cargo Turma 2026' });
    expect(within(dialog).getByRole('listitem')).toHaveTextContent('História e cultura · 16 nov · 18h00');
    expect(within(dialog).getByRole('link', { name: 'Ir para Acesso às aulas ao vivo' })).toHaveAttribute(
      'href',
      '/gestao/aulas-ao-vivo',
    );
    expect(within(dialog).queryByRole('button', { name: 'Excluir' })).not.toBeInTheDocument();
  });

  it('shows the refusal from the server too, when a class changed meanwhile', async () => {
    const { user } = await openRoles();
    await screen.findAllByRole('row');
    guardGeneticsWithMentoria();

    await user.click(within(row(/^Mentoria/)).getByRole('button', { name: 'Excluir' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Excluir' }));

    const dialog = await screen.findByRole('dialog', { name: 'Não é possível excluir o cargo Mentoria' });
    expect(await within(dialog).findByText(/Genética e pesquisa/)).toBeInTheDocument();
  });

  it('words the server\'s refusal neutrally until the classes are read (L9)', async () => {
    const held = gate();
    server.use(
      http.get(adminPaths.liveClasses, async () => {
        await held.opened;
      }),
    );
    const { user } = await openRoles();
    guardGeneticsWithMentoria();

    await user.click(within(row(/^Mentoria/)).getByRole('button', { name: 'Excluir' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Excluir' }));

    const dialog = await screen.findByRole('dialog', { name: 'Não é possível excluir o cargo Mentoria' });
    expect(dialog).toHaveAccessibleDescription(
      'Este cargo é o único de uma aula ao vivo que ainda não terminou: sem ele, a aula ficaria aberta a todas as contas ativas. Mude o acesso antes de excluir o cargo.',
    );
    expect(within(dialog).queryByRole('list')).not.toBeInTheDocument();

    held.open();

    expect(await within(dialog).findByText(/Genética e pesquisa/)).toBeInTheDocument();
  });

  it('creates a role, refusing a name already taken in any letter case', async () => {
    const { user } = await openRoles();

    await user.click(screen.getByRole('button', { name: 'Novo cargo' }));
    const dialog = screen.getByRole('dialog', { name: 'Novo cargo' });
    const field = within(dialog).getByRole('textbox', { name: 'Nome do cargo' });
    expect(field).toHaveFocus();

    await user.type(field, 'turma 2026');
    await user.click(within(dialog).getByRole('button', { name: 'Criar cargo' }));
    expect(await within(dialog).findByText('Já existe um cargo com este nome.')).toBeInTheDocument();

    await user.clear(field);
    await user.type(field, 'Monitoria');
    await user.click(within(dialog).getByRole('button', { name: 'Criar cargo' }));

    expect(await screen.findByText('Cargo Monitoria criado.')).toBeInTheDocument();
    expect(await screen.findByRole('row', { name: /^Monitoria/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Novo cargo' })).toHaveFocus();
  });

  it('reads «Criando…» while a new role is being created (L4)', async () => {
    const held = gate();
    server.use(
      http.post(adminPaths.roles, async () => {
        await held.opened;
      }),
    );
    const { user } = await openRoles();

    await user.click(screen.getByRole('button', { name: 'Novo cargo' }));
    const dialog = screen.getByRole('dialog', { name: 'Novo cargo' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Nome do cargo' }), 'Monitoria{Enter}');

    expect(await within(dialog).findByRole('button', { name: 'Criando…' })).toBeInTheDocument();
    // Sent from the field: the status region says it too.
    await waitFor(() => {
      expect(within(dialog).getByRole('status')).toHaveTextContent('Criando…');
    });

    held.open();

    expect(await screen.findByText('Cargo Monitoria criado.')).toBeInTheDocument();
  });

  it('tries a new role while the browser reports offline, so the failure shows and Escape or «Cancelar» closes', async () => {
    server.use(http.post(adminPaths.roles, () => HttpResponse.error()));
    const { user } = await openRoles();

    const failNewRole = async () => {
      await user.click(screen.getByRole('button', { name: 'Novo cargo' }));
      const dialog = screen.getByRole('dialog', { name: 'Novo cargo' });
      await user.type(within(dialog).getByRole('textbox', { name: 'Nome do cargo' }), 'Monitoria');
      await user.click(within(dialog).getByRole('button', { name: 'Criar cargo' }));

      expect(
        await within(dialog).findByText('Não foi possível concluir agora. Tente de novo em instantes.'),
      ).toBeInTheDocument();
      expect(within(dialog).getByRole('button', { name: 'Criar cargo' })).toBeInTheDocument();
      return dialog;
    };

    onlineManager.setOnline(false);
    try {
      const first = await failNewRole();
      const escape = createEvent.keyDown(first, { key: 'Escape' });
      fireEvent(first, escape);
      expect(escape.defaultPrevented).toBe(false);
      // The browser turns that Escape into `cancel`; jsdom does not, so the test does.
      fireEvent(first, new Event('cancel', { cancelable: true }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

      const second = await failNewRole();
      await user.click(within(second).getByRole('button', { name: 'Cancelar' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    } finally {
      onlineManager.setOnline(true);
    }
  });

  it('renames a role', async () => {
    const { user } = await openRoles();

    await user.click(within(row(/^Mentoria/)).getByRole('button', { name: 'Renomear' }));
    const dialog = screen.getByRole('dialog', { name: 'Renomear o cargo Mentoria' });
    const field = within(dialog).getByRole('textbox', { name: 'Nome do cargo' });
    await user.clear(field);
    await user.type(field, 'Mentoria avançada');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Cargo renomeado: Mentoria avançada.')).toBeInTheDocument();
  });
});
