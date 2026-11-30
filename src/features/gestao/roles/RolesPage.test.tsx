import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockLiveClasses } from '../../../mocks/mockDirectory';
import { renderRoute } from '../../../test/renderRoute';
// Loaded up front, so the route's lazy import resolves at once.
import './RolesPage';

async function openRoles() {
  const user = userEvent.setup();
  const rendered = renderRoute('/gestao/cargos', { session: 'admin' });
  await screen.findByRole('row', { name: /^Turma 2026/ });
  return { ...rendered, user };
}

const row = (name: RegExp) => screen.getByRole('row', { name });

describe('/gestao/cargos', () => {
  it('lists each role with its counts; admin is «Cargo do sistema», with no action', async () => {
    await openRoles();

    expect(screen.getByRole('heading', { level: 1, name: 'Cargos' })).toHaveFocus();
    const admin = row(/^admin/);
    expect(within(admin).getByText('Cargo do sistema')).toBeInTheDocument();
    expect(within(admin).queryByRole('button')).not.toBeInTheDocument();
    expect(within(row(/^Turma 2026/)).getAllByRole('cell').map((cell) => cell.textContent)).toEqual([
      '1',
      '2',
      'RenomearExcluir',
    ]);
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
    // Another admin leaves «Mentoria» as the only role of «Genética e pesquisa».
    const genetics = mockLiveClasses().find((liveClass) => liveClass.id === 'lvc_3x6z9y');
    if (genetics !== undefined) {
      genetics.roleIds = ['a7d3e9b1-4c2f-4a8e-b5d6-0e1f2a3b4c5d'];
    }

    await user.click(within(row(/^Mentoria/)).getByRole('button', { name: 'Excluir' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Excluir' }));

    const dialog = await screen.findByRole('dialog', { name: 'Não é possível excluir o cargo Mentoria' });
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
