import { useId } from 'react';

import { Button } from '../../../components/Button';
import { DataTable, dataCell, lastDataCell } from '../../../components/DataTable';
import { StatusBadge } from '../../../components/StatusBadge';
import type { AdminAccount, AdminRole } from '../api/adminContract';
import { roleNames } from '../roleSets';

/** What a row's button asks the page to open. */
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
 * One account. Each action is described by the person's name and e-mail (the e-mail alone for
 * an account without a name), so a list of the page's buttons stays distinct even between two
 * people of the same name. The admin's own row has no «Desativar» or «Redefinir senha», which
 * the server refuses anyway: «Sua conta» stands in their place, like «Cargo do sistema».
 */
function AccountRow({ account, roles, own, onAction }: AccountRowProps) {
  const nameId = useId();
  const emailId = useId();
  const names = roleNames(account.roleIds, roles);
  const active = account.status === 'active';
  const describedBy = account.displayName === null ? emailId : `${nameId} ${emailId}`;
  const act = (action: AccountAction) => () => {
    onAction(action, account);
  };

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
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" aria-describedby={describedBy} onClick={act('rename')}>
            Editar nome
          </Button>
          <Button variant="secondary" aria-describedby={describedBy} onClick={act('roles')}>
            Editar cargos
          </Button>
          {own ? (
            <span className="text-green-gray">Sua conta</span>
          ) : (
            <>
              {/* One element whose label changes, so focus stays on it after the change. */}
              <Button
                variant={active ? 'danger' : 'secondary'}
                aria-describedby={describedBy}
                onClick={act(active ? 'deactivate' : 'reactivate')}
              >
                {active ? 'Desativar' : 'Reativar'}
              </Button>
              <Button variant="danger" aria-describedby={describedBy} onClick={act('reset')}>
                Redefinir senha
              </Button>
            </>
          )}
        </div>
      </td>
    </tr>
  );
}
