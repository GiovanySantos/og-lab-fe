import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockLiveClasses } from '../../../mocks/mockDirectory';
import { recordRequests } from '../../../test/authMocks';
import { renderRoute } from '../../../test/renderRoute';
// Loaded up front, so the route's lazy import resolves at once.
import './LiveAccessPage';

const turmaId = '5c8e2f47-1a3b-4d6e-9f80-7b1c2d3e4f50';

async function openLiveAccess() {
  const user = userEvent.setup();
  const rendered = renderRoute('/gestao/aulas-ao-vivo', { session: 'admin' });
  await screen.findByRole('group', { name: 'História e cultura · 16 nov · 18h00' });
  return { ...rendered, user };
}

const classGroup = (name: string) => screen.getByRole('group', { name });

describe('/gestao/aulas-ao-vivo', () => {
  it('shows every class that has not ended as a fieldset, with its rule in words', async () => {
    await openLiveAccess();

    expect(screen.getByRole('heading', { level: 1, name: 'Acesso às aulas ao vivo' })).toHaveFocus();
    expect(classGroup('Conversa com especialistas · 12 nov · 19h00')).toHaveAccessibleDescription(
      'Aberta a todas as contas ativas.',
    );
    expect(classGroup('História e cultura · 16 nov · 18h00')).toHaveAccessibleDescription('Só para: Turma 2026.');
    expect(classGroup('Genética e pesquisa · 20 nov · 20h00')).toHaveAccessibleDescription(
      'Só para: Mentoria, Turma 2026.',
    );
    const group = classGroup('História e cultura · 16 nov · 18h00');
    const boxes = within(group).getAllByRole('checkbox');
    expect(boxes).toHaveLength(3);
    // Every box is enabled for an admin (Q3 (b)).
    for (const box of boxes) {
      expect(box).toBeEnabled();
    }
    expect(within(group).getByRole('checkbox', { name: 'Turma 2026' })).toBeChecked();
    expect(within(group).getByRole('group', { name: 'Cargos que dão acesso' })).toBeInTheDocument();
  });

  it('asks before leaving a class with no role, then saves it open to every active account', async () => {
    const { user } = await openLiveAccess();
    const writes = recordRequests('/admin/live-classes/:id/roles');
    const group = classGroup('História e cultura · 16 nov · 18h00');

    await user.click(within(group).getByRole('checkbox', { name: 'Turma 2026' }));
    const save = within(group.closest('form') ?? group).getByRole('button', { name: 'Salvar' });
    await user.click(save);

    const confirm = screen.getByRole('dialog', { name: 'Abrir «História e cultura» a todas as contas ativas?' });
    expect(confirm).toHaveAccessibleDescription('Sem cargos marcados, a aula fica aberta a todas as contas ativas.');
    await user.click(within(confirm).getByRole('button', { name: 'Salvar sem cargos' }));

    expect(await screen.findByText('Acesso salvo. Aberta a todas as contas ativas.')).toBeInTheDocument();
    expect(group).toHaveAccessibleDescription('Aberta a todas as contas ativas.');
    expect(save).toHaveFocus();
    await expect(writes[0]?.json()).resolves.toEqual({ roleIds: [], expectedRoleIds: [turmaId] });
  });

  it('refetches and says so when the roles changed meanwhile (409 stale)', async () => {
    const { user } = await openLiveAccess();
    const group = classGroup('Conversa com especialistas · 12 nov · 19h00');
    const live = mockLiveClasses().find((liveClass) => liveClass.id === 'lvc_4h7q1r');
    live?.roleIds.push(turmaId);

    await user.click(within(group).getByRole('checkbox', { name: 'Mentoria' }));
    await user.click(within(group.closest('form') ?? group).getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Os cargos mudaram enquanto você editava. Confira e salve de novo.')).toBeInTheDocument();
    expect(within(group).getByRole('checkbox', { name: 'Turma 2026' })).toBeChecked();
    expect(within(group).getByRole('checkbox', { name: 'Mentoria' })).not.toBeChecked();
    expect(group).toHaveAccessibleDescription('Só para: Turma 2026.');
  });
});
