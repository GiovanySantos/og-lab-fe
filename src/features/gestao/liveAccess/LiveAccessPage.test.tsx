import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import unavailable from '../../../../contracts/admin/v1/unavailable.json';
import { mockLiveClasses } from '../../../mocks/mockDirectory';
import { fixtureResponse } from '../../../mocks/sessionHandlers';
import { recordRequests } from '../../../test/authMocks';
import { renderRoute } from '../../../test/renderRoute';
import { server } from '../../../test/server';
import { adminKeys, adminPaths } from '../api/adminApi';
import type { AdminLiveClass } from '../api/adminContract';
// Loaded up front, so the route's lazy import resolves at once.
import './LiveAccessPage';

const turmaId = '5c8e2f47-1a3b-4d6e-9f80-7b1c2d3e4f50';
const mentoriaId = 'a7d3e9b1-4c2f-4a8e-b5d6-0e1f2a3b4c5d';
const history = 'História e cultura · 16 nov · 18h00';

async function openLiveAccess() {
  const user = userEvent.setup();
  const rendered = renderRoute('/gestao/aulas-ao-vivo', { session: 'admin' });
  await screen.findByRole('group', { name: history });
  return { ...rendered, user };
}

const classGroup = (name: string) => screen.getByRole('group', { name });
const saveButton = (group: HTMLElement) => within(group.closest('form') ?? group).getByRole('button', { name: 'Salvar' });

describe('/gestao/aulas-ao-vivo', () => {
  it('shows every class that has not ended as a fieldset, with its rule in words', async () => {
    await openLiveAccess();

    expect(screen.getByRole('heading', { level: 1, name: 'Acesso às aulas ao vivo' })).toHaveFocus();
    expect(classGroup('Conversa com especialistas · 12 nov · 19h00')).toHaveAccessibleDescription(
      'Aberta a todas as contas ativas.',
    );
    expect(classGroup(history)).toHaveAccessibleDescription('Só para: Turma 2026.');
    expect(classGroup('Genética e pesquisa · 20 nov · 20h00')).toHaveAccessibleDescription(
      'Só para: Mentoria, Turma 2026.',
    );
    const group = classGroup(history);
    const boxes = within(group).getAllByRole('checkbox');
    expect(boxes).toHaveLength(3);
    // Every box is enabled for an admin (Q3 (b)).
    for (const box of boxes) {
      expect(box).toBeEnabled();
    }
    expect(within(group).getByRole('checkbox', { name: 'Turma 2026' })).toBeChecked();
    expect(within(group).getByRole('group', { name: 'Cargos que dão acesso' })).toBeInTheDocument();
  });

  it('heads each class with an h2 in its legend, which also describes its «Salvar» (M1, B5)', async () => {
    await openLiveAccess();

    const headings = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
    expect(headings).toEqual([
      'Conversa com especialistas · 12 nov · 19h00',
      history,
      'Genética e pesquisa · 20 nov · 20h00',
    ]);
    expect(saveButton(classGroup(history))).toHaveAccessibleDescription(history);
  });

  it('asks before leaving a class with no role, then saves it open to every active account', async () => {
    const { user } = await openLiveAccess();
    const writes = recordRequests('/admin/live-classes/:id/roles');
    const group = classGroup(history);

    await user.click(within(group).getByRole('checkbox', { name: 'Turma 2026' }));
    const save = saveButton(group);
    await user.click(save);

    const confirm = screen.getByRole('dialog', { name: 'Abrir «História e cultura» a todas as contas ativas?' });
    expect(confirm).toHaveAccessibleDescription('Sem cargos marcados, a aula fica aberta a todas as contas ativas.');
    await user.click(within(confirm).getByRole('button', { name: 'Salvar sem cargos' }));

    expect(await screen.findByText('Acesso salvo. Aberta a todas as contas ativas.')).toBeInTheDocument();
    expect(group).toHaveAccessibleDescription('Aberta a todas as contas ativas.');
    expect(save).toHaveFocus();
    await expect(writes[0]?.json()).resolves.toEqual({ roleIds: [], expectedRoleIds: [turmaId] });
  });

  it('keeps the «sem cargos» dialog open with the failure inside it (M7)', async () => {
    server.use(http.put('/admin/live-classes/:id/roles', () => fixtureResponse(unavailable)));
    const { user } = await openLiveAccess();
    const group = classGroup(history);

    await user.click(within(group).getByRole('checkbox', { name: 'Turma 2026' }));
    await user.click(saveButton(group));
    const confirm = screen.getByRole('dialog', { name: 'Abrir «História e cultura» a todas as contas ativas?' });
    await user.click(within(confirm).getByRole('button', { name: 'Salvar sem cargos' }));

    expect(
      await within(confirm).findByText('Não foi possível concluir agora. Tente de novo em instantes.'),
    ).toBeInTheDocument();
    expect(confirm).toHaveAttribute('open');
    expect(within(confirm).getByRole('button', { name: 'Salvar sem cargos' })).toBeInTheDocument();
    expect(group).toHaveAccessibleDescription('Só para: Turma 2026.');
  });

  it('refetches and says so when the roles changed meanwhile (409 stale)', async () => {
    const { user } = await openLiveAccess();
    const group = classGroup('Conversa com especialistas · 12 nov · 19h00');
    const live = mockLiveClasses().find((liveClass) => liveClass.id === 'lvc_4h7q1r');
    live?.roleIds.push(turmaId);

    await user.click(within(group).getByRole('checkbox', { name: 'Mentoria' }));
    await user.click(saveButton(group));

    expect(await screen.findByText('Os cargos mudaram enquanto você editava. Confira e salve de novo.')).toBeInTheDocument();
    expect(within(group).getByRole('checkbox', { name: 'Turma 2026' })).toBeChecked();
    expect(within(group).getByRole('checkbox', { name: 'Mentoria' })).not.toBeChecked();
    expect(group).toHaveAccessibleDescription('Só para: Turma 2026.');
  });

  it('follows a class changed meanwhile once the list is read again, when it is not being edited (CR-L8)', async () => {
    const { user } = await openLiveAccess();
    const historyGroup = classGroup(history);
    // Another admin adds «Mentoria» to «História e cultura».
    mockLiveClasses().find((liveClass) => liveClass.id === 'lvc_8n2w5t')?.roleIds.push(mentoriaId);

    // Saving another class reads the list again.
    const talk = classGroup('Conversa com especialistas · 12 nov · 19h00');
    await user.click(within(talk).getByRole('checkbox', { name: 'Mentoria' }));
    await user.click(saveButton(talk));
    expect(await screen.findByText('Acesso salvo. Só para: Mentoria.')).toBeInTheDocument();

    await waitFor(() => {
      expect(historyGroup).toHaveAccessibleDescription('Só para: Mentoria, Turma 2026.');
    });
    expect(within(historyGroup).getByRole('checkbox', { name: 'Mentoria' })).toBeChecked();
    expect(screen.queryByText('Os cargos mudaram enquanto você editava. Confira e salve de novo.')).not.toBeInTheDocument();
  });

  it('keeps an edit in progress when the list is read again, and its save then reads the change (CR-L8)', async () => {
    const { user, queryClient } = await openLiveAccess();
    const historyGroup = classGroup(history);
    await user.click(within(historyGroup).getByRole('checkbox', { name: 'admin' }));
    mockLiveClasses().find((liveClass) => liveClass.id === 'lvc_8n2w5t')?.roleIds.push(mentoriaId);

    const talk = classGroup('Conversa com especialistas · 12 nov · 19h00');
    await user.click(within(talk).getByRole('checkbox', { name: 'Mentoria' }));
    await user.click(saveButton(talk));
    expect(await screen.findByText('Acesso salvo. Só para: Mentoria.')).toBeInTheDocument();
    // The list read again already holds the other admin's change.
    await waitFor(() => {
      const classes = queryClient.getQueryData<readonly AdminLiveClass[]>(adminKeys.liveClasses());
      expect(classes?.find((liveClass) => liveClass.id === 'lvc_8n2w5t')?.roleIds).toContain(mentoriaId);
    });

    expect(historyGroup).toHaveAccessibleDescription('Só para: Turma 2026.');
    expect(within(historyGroup).getByRole('checkbox', { name: 'admin' })).toBeChecked();
    expect(within(historyGroup).getByRole('checkbox', { name: 'Mentoria' })).not.toBeChecked();

    await user.click(saveButton(historyGroup));

    expect(await screen.findByText('Os cargos mudaram enquanto você editava. Confira e salve de novo.')).toBeInTheDocument();
    expect(historyGroup).toHaveAccessibleDescription('Só para: Mentoria, Turma 2026.');
  });

  it('moves focus to the h1 before reading again after a failed read (A2)', async () => {
    const user = userEvent.setup();
    server.use(http.get(adminPaths.liveClasses, () => fixtureResponse(unavailable), { once: true }));
    renderRoute('/gestao/aulas-ao-vivo', { session: 'admin' });

    const retry = await screen.findByRole('button', { name: 'Tentar novamente' });
    expect(retry).toHaveAccessibleDescription('Não foi possível carregar as aulas ao vivo.');
    await user.click(retry);

    expect(screen.getByRole('heading', { level: 1, name: 'Acesso às aulas ao vivo' })).toHaveFocus();
    expect(await screen.findByRole('group', { name: history })).toBeInTheDocument();
  });
});
