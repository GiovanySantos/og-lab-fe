import { useId } from 'react';

import { Button } from '../../../components/Button';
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

const cell = 'border-b border-forest-green py-3 pr-4 align-top';

/**
 * Nome, E-mail, Situação, Cargos and the row's actions. Status is text («Ativa», «Inativa»,
 * «Troca de senha pendente»), never colour alone. Each action is described by the row's name,
 * so a list of the page's buttons stays distinct. Wider than a phone, the table scrolls inside
 * its own focusable region, which data tables may do at 320 px (WCAG 1.4.10).
 */
export function AccountsTable({ accounts, roles, ownId, onAction }: AccountsTableProps) {
  const captionId = useId();

  return (
    <div role="region" aria-labelledby={captionId} tabIndex={0} className="mt-4 overflow-x-auto rounded-sm">
      <table className="w-full min-w-3xl border-collapse text-left">
        <caption id={captionId} className="sr-only">
          Contas
        </caption>
        <thead>
          <tr className="border-b border-action-green">
            <th scope="col" className="py-2 pr-4 font-semibold">
              Nome
            </th>
            <th scope="col" className="py-2 pr-4 font-semibold">
              E-mail
            </th>
            <th scope="col" className="py-2 pr-4 font-semibold">
              Situação
            </th>
            <th scope="col" className="py-2 pr-4 font-semibold">
              Cargos
            </th>
            <th scope="col" className="py-2 font-semibold">
              Ações
            </th>
          </tr>
        </thead>
        <tbody>
          {accounts.map((account) => (
            <AccountRow
              key={account.id}
              account={account}
              roles={roles}
              own={account.id === ownId}
              onAction={onAction}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface AccountRowProps {
  readonly account: AdminAccount;
  readonly roles: readonly AdminRole[];
  readonly own: boolean;
  readonly onAction: (action: AccountAction, account: AdminAccount) => void;
}

function AccountRow({ account, roles, own, onAction }: AccountRowProps) {
  const nameId = useId();
  const names = roleNames(account.roleIds, roles);
  const active = account.status === 'active';
  const act = (action: AccountAction) => () => {
    onAction(action, account);
  };

  return (
    <tr>
      <th scope="row" id={nameId} className={`${cell} font-normal wrap-anywhere`}>
        {account.displayName ?? <span className="text-green-gray">Sem nome</span>}
        {own && (
          <>
            {' '}
            <span className="text-green-gray">(você)</span>
          </>
        )}
      </th>
      <td className={`${cell} wrap-anywhere`}>{account.email}</td>
      <td className={cell}>
        <StatusBadge tone={active ? 'standard' : 'muted'}>{active ? 'Ativa' : 'Inativa'}</StatusBadge>
        {account.mustChangePassword && <p className="mt-1 text-sm text-green-gray">Troca de senha pendente</p>}
      </td>
      <td className={cell}>{names.length === 0 ? <span className="text-green-gray">Nenhum</span> : names.join(', ')}</td>
      <td className="border-b border-forest-green py-3 align-top">
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" aria-describedby={nameId} onClick={act('rename')}>
            Editar nome
          </Button>
          <Button variant="secondary" aria-describedby={nameId} onClick={act('roles')}>
            Cargos
          </Button>
          {/* One element whose label changes, so focus stays on it after the change. */}
          <Button variant="secondary" aria-describedby={nameId} onClick={act(active ? 'deactivate' : 'reactivate')}>
            {active ? 'Desativar' : 'Reativar'}
          </Button>
          <Button variant="secondary" aria-describedby={nameId} onClick={act('reset')}>
            Redefinir senha
          </Button>
        </div>
      </td>
    </tr>
  );
}
