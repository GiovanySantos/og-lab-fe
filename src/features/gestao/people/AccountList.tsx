import type { AdminAccount, AdminRole } from '../api/adminContract';
import { roleNames } from '../roleSets';

interface AccountListProps {
  readonly accounts: readonly AdminAccount[];
  readonly roles: readonly AdminRole[];
  /** The signed-in admin's own account, marked «(você)». */
  readonly ownId: string;
  /** Opens the person's record («Pessoa»). */
  readonly onOpen: (account: AdminAccount) => void;
  readonly className?: string;
}

/**
 * The accounts of one page, on the panel's «Pessoas» tile and on the «Pessoas» screen: each row
 * one pill button that opens the person's record, with the name («(você)» on the admin's own),
 * the e-mail and roles, «Troca de senha pendente» when it applies, and the status as text
 * («Ativa», «Inativa»), never colour alone. A row's button is keyed by the account, so a refetch
 * keeps it, and the focus a closing dialog gives back to it.
 */
export function AccountList({ accounts, roles, ownId, onOpen, className = '' }: AccountListProps) {
  return (
    <ul aria-label="Contas" className={`flex flex-col gap-1.5 ${className}`}>
      {accounts.map((account) => {
        const active = account.status === 'active';
        const details = [account.email, ...roleNames(account.roleIds, roles)].join(' · ');

        return (
          <li key={account.id}>
            <button
              type="button"
              onClick={() => {
                onOpen(account);
              }}
              className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-[1.375rem] border border-transparent bg-plant-black/32 py-2 pr-3 pl-4 text-left -outline-offset-2 hover:bg-off-white/8"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-[0.9375rem] font-semibold wrap-break-word">
                  {account.displayName ?? <span className="text-green-gray">Sem nome</span>}
                  {account.id === ownId && (
                    <>
                      {' '}
                      <span className="font-normal text-green-gray">(você)</span>
                    </>
                  )}
                </span>{' '}
                <span className="truncate text-sm text-green-gray">{details}</span>{' '}
                {account.mustChangePassword && <span className="text-sm text-og-gold">Troca de senha pendente</span>}
              </span>{' '}
              <AccountStatusChip active={active} />
              <span aria-hidden="true" className="text-lg text-green-gray">
                ›
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** «Ativa» or «Inativa» on a filled chip, with no outline (owner, 2026-12-11): the word carries the meaning. */
export function AccountStatusChip({ active }: { readonly active: boolean }) {
  return (
    <span
      className={`inline-flex min-h-8 flex-none items-center rounded-full border border-transparent px-3 text-sm font-semibold ${active ? 'bg-success-green/22 text-off-white' : 'bg-green-gray/18 text-green-gray'}`}
    >
      {active ? 'Ativa' : 'Inativa'}
    </span>
  );
}
