import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { adminKeys } from '../api/adminApi';
import type { AccountsPage, AdminAccount } from '../api/adminContract';

/**
 * After a confirmed write: the account as the server answered it replaces the row on every
 * cached page at once (it is the database's state, not a guess), and the lists are read again.
 * A change of roles also refreshes the roles' counts.
 */
export function useAccountCache() {
  const queryClient = useQueryClient();

  return useCallback(
    (account: AdminAccount | null, rolesChanged = false) => {
      if (account !== null) {
        queryClient.setQueriesData<AccountsPage>({ queryKey: adminKeys.accounts() }, (page) =>
          page === undefined
            ? page
            : { ...page, accounts: page.accounts.map((row) => (row.id === account.id ? account : row)) },
        );
      }
      void queryClient.invalidateQueries({ queryKey: adminKeys.accounts() });
      if (rolesChanged) {
        void queryClient.invalidateQueries({ queryKey: adminKeys.roles() });
      }
    },
    [queryClient],
  );
}

/** How the screens name a person: the display name, or the e-mail of an account without one. */
export function personName(account: AdminAccount): string {
  return account.displayName ?? account.email;
}
