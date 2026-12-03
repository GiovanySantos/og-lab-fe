import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { buttonClasses } from '../../../components/buttonClasses';
import type { AdminAccount } from '../api/adminContract';
import { AccountsTable } from './AccountsTable';

function account(id: string, displayName: string | null, email: string, status: AdminAccount['status']): AdminAccount {
  return { id, email, displayName, status, mustChangePassword: false, roleIds: [], createdAt: '2026-11-20T12:00:00.000Z' };
}

const ana = account('ana', 'Ana Souza', 'ana.souza@example.com', 'active');
const bruno = account('bruno', 'Bruno Lima', 'bruno.lima@example.com', 'active');
const carla = account('carla', 'Carla Mendes', 'carla.mendes@example.com', 'inactive');
const daniel = account('daniel', null, 'daniel.rocha@example.com', 'inactive');

function renderTable() {
  const onAction = vi.fn();
  const user = userEvent.setup();
  render(<AccountsTable accounts={[ana, bruno, carla, daniel]} roles={[]} ownId="bruno" onAction={onAction} />);
  return { user, onAction };
}

const row = (name: RegExp) => screen.getByRole('row', { name });
const manage = (rowElement: HTMLElement) => within(rowElement).getByRole('button', { name: /^Gerenciar/ });
const itemNames = (rowElement: HTMLElement) => within(rowElement).getAllByRole('menuitem').map((item) => item.textContent);

describe('AccountsTable: one «Gerenciar» per person (owner, P2)', () => {
  it('gives each row one button, named by the person, or the e-mail alone without a name', () => {
    renderTable();

    expect(within(row(/^Ana Souza/)).getAllByRole('button')).toHaveLength(1);
    expect(manage(row(/^Ana Souza/))).toHaveAccessibleName('Gerenciar Ana Souza ana.souza@example.com');
    expect(manage(row(/^Sem nome/))).toHaveAccessibleName('Gerenciar daniel.rocha@example.com');
    expect(manage(row(/^Ana Souza/)).className).toContain(buttonClasses('secondary'));
  });

  it('holds the four actions, «Desativar» and «Redefinir senha» in danger', async () => {
    const { user } = renderTable();
    const anaRow = row(/^Ana Souza/);

    await user.click(manage(anaRow));

    expect(within(anaRow).getByRole('menu')).toHaveAccessibleName('Gerenciar Ana Souza ana.souza@example.com');
    expect(itemNames(anaRow)).toEqual(['Editar nome', 'Editar cargos', 'Desativar', 'Redefinir senha']);
    for (const name of ['Desativar', 'Redefinir senha']) {
      expect(within(anaRow).getByRole('menuitem', { name }).className).toContain(buttonClasses('danger'));
    }
    for (const name of ['Editar nome', 'Editar cargos']) {
      expect(within(anaRow).getByRole('menuitem', { name }).className).toContain(buttonClasses('secondary'));
    }
  });

  it('offers «Reativar», not in danger, on an inactive account', async () => {
    const { user } = renderTable();
    const carlaRow = row(/^Carla Mendes/);

    await user.click(manage(carlaRow));

    expect(itemNames(carlaRow)).toEqual(['Editar nome', 'Editar cargos', 'Reativar', 'Redefinir senha']);
    expect(within(carlaRow).getByRole('menuitem', { name: 'Reativar' }).className).toContain(buttonClasses('secondary'));
  });

  it('keeps the own row to «Editar nome» and «Editar cargos», with «Sua conta» in place of the others', async () => {
    const { user } = renderTable();
    const ownRow = row(/^Bruno Lima \(você\)/);

    expect(within(ownRow).getByText('Sua conta')).toBeInTheDocument();
    expect(manage(ownRow)).toHaveAccessibleDescription('Sua conta');

    await user.click(manage(ownRow));

    expect(itemNames(ownRow)).toEqual(['Editar nome', 'Editar cargos']);
  });

  it('asks for the chosen action on the row\'s account, with focus back on its «Gerenciar»', async () => {
    const { user, onAction } = renderTable();
    const carlaRow = row(/^Carla Mendes/);
    const button = manage(carlaRow);

    button.focus();
    await user.keyboard('{ArrowUp}{Enter}');

    expect(onAction).toHaveBeenCalledExactlyOnceWith('reset', carla);
    expect(button).toHaveFocus();
    expect(within(carlaRow).queryByRole('menu')).not.toBeInTheDocument();

    await user.keyboard('{Enter}{ArrowDown}{ArrowDown}{Enter}');
    expect(onAction).toHaveBeenLastCalledWith('reactivate', carla);
  });

  it('keeps one menu open at a time: opening another row\'s closes the first once the click lands', async () => {
    const { user } = renderTable();
    const carla = manage(row(/^Carla Mendes/));

    await user.click(manage(row(/^Ana Souza/)));
    await user.pointer({ keys: '[MouseLeft>]', target: carla });
    // Closing on the press would shrink Ana's row and move Carla's «Gerenciar» from under the pointer.
    expect(within(row(/^Ana Souza/)).getByRole('menu')).toBeInTheDocument();
    await user.pointer({ keys: '[/MouseLeft]', target: carla });

    expect(screen.getAllByRole('menu')).toHaveLength(1);
    expect(within(row(/^Carla Mendes/)).getByRole('menuitem', { name: 'Editar nome' })).toHaveFocus();
  });
});
