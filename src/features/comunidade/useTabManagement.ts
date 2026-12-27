import { useMutation, useQueryClient } from '@tanstack/react-query';

import { failedTitle, showErrorToast } from '../../components/errorToast';
import { useToast } from '../../components/toastContext';
import { useSession } from '../auth/useSession';
import { communityApi, refreshManaged, useManagedTabs } from './api/communityApi';
import { communityFailureMessage, type ManagedTab, type ManagedTabs } from './api/communityContract';

/**
 * The admins' list of tabs, or `undefined`: for anyone but an admin (no request is sent), while
 * it loads, and when it fails, such as a session that must confirm its second factor or an API
 * before these routes, so the management shows only once og-lab-be answers it.
 */
export function useTabManagement(): ManagedTabs | undefined {
  const { state } = useSession();
  const admin = state.status === 'signedIn' && state.user.isAdmin;
  const managed = useManagedTabs(admin);

  return admin ? managed.data : undefined;
}

/** «Desarquivar»: the tab is back for its members, at once, with no dialog: nothing is lost. */
export function useUnarchive(tab: ManagedTab) {
  const queryClient = useQueryClient();
  const showToast = useToast();

  return useMutation({
    mutationFn: () => communityApi.setArchived(tab.id, false),
    onSuccess: () => {
      refreshManaged(queryClient);
      showToast(`Aba ${tab.name} desarquivada.`);
    },
    onError: (error) => {
      showErrorToast({ title: failedTitle, detail: communityFailureMessage(error) });
    },
  });
}

