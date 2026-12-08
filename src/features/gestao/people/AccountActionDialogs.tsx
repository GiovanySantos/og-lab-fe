import { useMutation } from '@tanstack/react-query';

import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { adminApi } from '../api/adminApi';
import type { AdminAccount } from '../api/adminContract';
import { adminFailureMessage } from '../api/adminErrors';
import { personName, useAccountCache } from './useAccountCache';

interface StatusDialogProps {
  readonly account: AdminAccount;
  readonly onDone: (status: string) => void;
  readonly onCancel: () => void;
}

/** «Desativar»: the account stops working on its next request; its sessions end. */
export function DeactivateDialog({ account, onDone, onCancel }: StatusDialogProps) {
  const updateCache = useAccountCache();
  const mutation = useMutation({
    mutationFn: () => adminApi.deactivateAccount(account.id),
    onSuccess: (changed) => {
      updateCache(changed);
      onDone(`Conta de ${personName(changed)} desativada.`);
    },
    onError: () => {
      updateCache(null);
    },
    gcTime: 0,
  });

  return (
    <ConfirmDialog
      title={`Desativar a conta de ${personName(account)}?`}
      message="A pessoa sai de todas as sessões e não consegue mais entrar. Nada é apagado: «Reativar» devolve o acesso."
      confirmLabel="Desativar"
      tone="danger"
      pendingLabel="Desativando…"
      pending={mutation.isPending}
      error={
        mutation.isError
          ? adminFailureMessage(mutation.error, {
              self: 'Você não pode desativar a sua própria conta.',
              targetIsAdmin: 'Não é possível desativar outra conta de admin.',
            })
          : undefined
      }
      onConfirm={() => {
        mutation.mutate();
      }}
      onCancel={onCancel}
    />
  );
}

/** «Reativar»: the account works again; an account never registered still needs «Redefinir senha» (N8). */
export function ReactivateDialog({ account, onDone, onCancel }: StatusDialogProps) {
  const updateCache = useAccountCache();
  const mutation = useMutation({
    mutationFn: () => adminApi.reactivateAccount(account.id),
    onSuccess: (changed) => {
      updateCache(changed);
      onDone(`Conta de ${personName(changed)} reativada.`);
    },
    onError: () => {
      updateCache(null);
    },
    gcTime: 0,
  });

  return (
    <ConfirmDialog
      title={`Reativar a conta de ${personName(account)}?`}
      message="A pessoa volta a ter acesso. Se ela não tiver uma senha que funcione, use «Redefinir senha» em seguida."
      confirmLabel="Reativar"
      pendingLabel="Reativando…"
      pending={mutation.isPending}
      error={mutation.isError ? adminFailureMessage(mutation.error) : undefined}
      onConfirm={() => {
        mutation.mutate();
      }}
      onCancel={onCancel}
    />
  );
}

interface ResetPasswordDialogProps {
  readonly account: AdminAccount;
  /** Hands the temporary password to the page's next dialog; it never reaches the mutation's data. */
  readonly onPassword: (password: string) => void;
  readonly onCancel: () => void;
}

/**
 * «Redefinir senha»: the old password stops working, the person's sessions end, and a
 * temporary password appears once. An inactive account may be reset and stays inactive
 * (Tech Lead, 2026-11-30), and the dialog says so.
 */
export function ResetPasswordDialog({ account, onPassword, onCancel }: ResetPasswordDialogProps) {
  const updateCache = useAccountCache();
  const mutation = useMutation({
    mutationFn: async (): Promise<void> => {
      onPassword(await adminApi.resetPassword(account.id));
    },
    onSettled: () => {
      updateCache(null);
    },
    gcTime: 0,
  });
  const inactiveNote = account.status === 'inactive' ? ' A conta continua desativada.' : '';

  return (
    <ConfirmDialog
      title={`Redefinir a senha de ${personName(account)}?`}
      message={`A senha atual deixa de valer e as sessões abertas da pessoa terminam. Uma senha temporária aparece em seguida, uma única vez.${inactiveNote}`}
      confirmLabel="Redefinir senha"
      tone="danger"
      pendingLabel="Redefinindo…"
      pending={mutation.isPending}
      error={
        mutation.isError
          ? adminFailureMessage(mutation.error, {
              self: 'Você não pode redefinir a senha da sua própria conta.',
              targetIsAdmin: 'Não é possível redefinir a senha de outra conta de admin.',
            })
          : undefined
      }
      onConfirm={() => {
        mutation.mutate();
      }}
      onCancel={onCancel}
    />
  );
}
