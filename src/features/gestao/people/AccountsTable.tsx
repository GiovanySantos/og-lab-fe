import { useId } from 'react';

import { DataTable, dataCell, lastDataCell } from '../../../components/DataTable';
import { type MenuAction, MenuButton } from '../../../components/MenuButton';
import { StatusBadge } from '../../../components/StatusBadge';
import type { AdminAccount, AdminRole } from '../api/adminContract';
import { roleNames } from '../roleSets';

/** What a row's «Gerenciar» item asks the page to open. */
export type AccountAction = 'rename' | 'roles' | 'deactivate' | 'reactivate' | 'reset';

interface AccountsTableProps {
  readonly accounts: readonly AdminAccount[];
  readonly roles: readonly AdminRole[];
  /** The signed-in admin's own account, marked «(você)». */
  readonly ownId: string;
  readonly onAction: (action: AccountAction, account: AdminAccount) => void;
}

const columns = ['Nome', 'E-mail', 'Situação', 'Cargos', 'Ações'] as const;

/**
 * Nome, E-mail, Situação, Cargos and the row's actions, in the kit's `DataTable`. Status is
 * text («Ativa», «Inativa», «Troca de senha pendente»), never colour alone.
 */
export function AccountsTable({ accounts, roles, ownId, onAction }: AccountsTableProps) {
  return (
    <DataTable caption="Contas" columns={columns} minWidth="min-w-3xl" className="mt-4">
      {accounts.map((account) => (
        <AccountRow key={account.id} account={account} roles={roles} own={account.id === ownId} onAction={onAction} />
      ))}
    </DataTable>
  );
}

interface AccountRowProps {
  readonly account: AdminAccount;
  readonly roles: readonly AdminRole[];
  readonly own: boolean;
  readonly onAction: (action: AccountAction, account: AdminAccount) => void;
}

/**
 * One account. Its actions sit behind one «Gerenciar» (owner, 2026-12-01), named by the person's
 * name and e-mail (the e-mail alone for an account without a name), so a list of the page's
 * buttons stays distinct even between two people of the same name; a dialog an item opens
 * returns focus to it. The admin's own row has no «Desativar» or «Redefinir senha», which the
 * server refuses anyway: «Sua conta» stands in their place and describes «Gerenciar».
 */
function AccountRow({ account, roles, own, onAction }: AccountRowProps) {
  const nameId = useId();
  const emailId = useId();
  const ownNoteId = useId();
  const names = roleNames(account.roleIds, roles);
  const active = account.status === 'active';
  const item = (
    id: string,
    label: string,
    action: AccountAction,
    variant: MenuAction['variant'] = 'secondary',
  ): MenuAction => ({
    id,
    label,
    variant,
    onSelect: () => {
      onAction(action, account);
    },
  });
  // «Desativar» and «Reativar» share one id: a refetch that flips the status keeps the item and its focus.
  const items = [
    item('rename', 'Editar nome', 'rename'),
    item('roles', 'Editar cargos', 'roles'),
    ...(own
      ? []
      : [
          active ? item('status', 'Desativar', 'deactivate', 'danger') : item('status', 'Reativar', 'reactivate'),
          item('reset', 'Redefinir senha', 'reset', 'danger'),
        ]),
  ];

  return (
    <tr>
      <th scope="row" className={`${dataCell} font-normal wrap-anywhere`}>
        <span id={nameId}>{account.displayName ?? <span className="text-green-gray">Sem nome</span>}</span>
        {own && (
          <>
            {' '}
            <span className="text-green-gray">(você)</span>
          </>
        )}
      </th>
      <td id={emailId} className={`${dataCell} wrap-anywhere`}>
        {account.email}
      </td>
      <td className={dataCell}>
        <StatusBadge tone={active ? 'standard' : 'muted'}>{active ? 'Ativa' : 'Inativa'}</StatusBadge>
        {account.mustChangePassword && <p className="mt-1 text-sm text-green-gray">Troca de senha pendente</p>}
      </td>
      <td className={dataCell}>{names.length === 0 ? <span className="text-green-gray">Nenhum</span> : names.join(', ')}</td>
      <td className={lastDataCell}>
        {/* As wide as «Redefinir senha», so opening a menu never reflows the table. */}
        <MenuButton
          label="Gerenciar"
          targetIds={account.displayName === null ? emailId : `${nameId} ${emailId}`}
          describedBy={own ? ownNoteId : undefined}
          items={items}
          className="w-48"
        />
        {own && (
          <p id={ownNoteId} className="mt-2 text-green-gray">
            Sua conta
          </p>
        )}
      </td>
    </tr>
  );
}
