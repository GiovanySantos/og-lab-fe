import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { FormDialog } from '../../../components/FormDialog';
import { type RoleSetChange, adminApi } from '../api/adminApi';
import type { AdminAccount, AdminRole } from '../api/adminContract';
import { adminFailureMessage, adminRefusal, staleMessage } from '../api/adminErrors';
import { RoleCheckboxes, adminHint, ownAdminHint } from '../RoleCheckboxes';
import { toRoleIds, toggled } from '../roleSets';
import { personName, useAccountCache } from './useAccountCache';

interface AccountRolesDialogProps {
  readonly account: AdminAccount;
  readonly roles: readonly AdminRole[];
  /** The signed-in admin's own account: the `admin` box warns that leaving it loses «Gestão». */
  readonly own: boolean;
  /** Reads the list again and returns this account as it is now, or `undefined` when it left the page. */
  readonly refetchAccount: () => Promise<AdminAccount | undefined>;
  readonly onDone: (status: string) => void;
  readonly onCancel: () => void;
}

/**
 * «Editar cargos» of one person. The write carries the set this dialog showed
 * (`expectedRoleIds`, M3); when someone changed it meanwhile, the answer is 409 `stale.json`,
 * nothing changes, and the dialog shows the current set with «Os cargos mudaram enquanto você
 * editava…».
 */
export function AccountRolesDialog({ account, roles, own, refetchAccount, onDone, onCancel }: AccountRolesDialogProps) {
  const firstRef = useRef<HTMLInputElement>(null);
  const [shown, setShown] = useState<readonly string[]>(account.roleIds);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set(account.roleIds));
  const [staleNotice, setStaleNotice] = useState(false);
  const updateCache = useAccountCache();
  const mutation = useMutation({
    mutationFn: (change: RoleSetChange) => adminApi.setAccountRoles(account.id, change),
    onSuccess: (changed) => {
      updateCache(changed, true);
      onDone(`Cargos de ${personName(changed)} salvos.`);
    },
    onError: async (error) => {
      if (adminRefusal(error) !== 'stale') {
        updateCache(null);
        return;
      }

      const current = await refetchAccount();

      if (current !== undefined) {
        setShown(current.roleIds);
        setSelected(new Set(current.roleIds));
      }
      setStaleNotice(true);
    },
    gcTime: 0,
  });

  const failure =
    mutation.isError && adminRefusal(mutation.error) !== 'stale'
      ? adminFailureMessage(mutation.error, { targetIsAdmin: 'Não é possível tirar o cargo admin de outra conta de admin.' })
      : undefined;

  return (
    <FormDialog
      title={`Editar cargos de ${personName(account)}`}
      submitLabel="Salvar"
      pendingLabel="Salvando…"
      pending={mutation.isPending}
      error={staleNotice && failure === undefined ? staleMessage : failure}
      onSubmit={() => {
        setStaleNotice(false);
        mutation.mutate({ roleIds: toRoleIds(selected), expectedRoleIds: [...shown] });
      }}
      onCancel={onCancel}
      initialFocusRef={firstRef}
    >
      <RoleCheckboxes
        legend="Cargos"
        roles={roles}
        selected={selected}
        adminHint={own ? ownAdminHint : adminHint}
        firstRef={firstRef}
        onChange={(roleId, checked) => {
          setSelected((current) => toggled(current, roleId, checked));
        }}
      />
    </FormDialog>
  );
}
