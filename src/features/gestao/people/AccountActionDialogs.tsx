import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { TextField } from '../../../components/TextField';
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
  /** After og-lab-be locked the password and sent the recovery e-mail. */
  readonly onSent: () => void;
  readonly onCancel: () => void;
}

/**
 * «Redefinir senha»: the old password stops working, the person's sessions end, and they get
 * an e-mail with a link to set a new one. An inactive account is refused (`inactive.json`).
 */
export function ResetPasswordDialog({ account, onSent, onCancel }: ResetPasswordDialogProps) {
  const updateCache = useAccountCache();
  const mutation = useMutation({
    mutationFn: async (): Promise<void> => {
      await adminApi.resetPassword(account.id);
      onSent();
    },
    onSettled: () => {
      updateCache(null);
    },
    gcTime: 0,
  });

  return (
    <ConfirmDialog
      title={`Redefinir a senha de ${personName(account)}?`}
      message={`A senha atual deixa de valer e as sessões abertas da pessoa terminam. Ela recebe em ${account.email} um link para criar uma nova senha.`}
      confirmLabel="Redefinir senha"
      tone="danger"
      pendingLabel="Enviando…"
      pending={mutation.isPending}
      error={
        mutation.isError
          ? adminFailureMessage(mutation.error, {
              self: 'Você não pode redefinir a senha da sua própria conta.',
              targetIsAdmin: 'Não é possível redefinir a senha de outra conta de admin.',
              inactive: 'Esta conta está desativada: reative a conta antes de redefinir a senha.',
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

const eraseMismatch = 'Digite o e-mail da conta exatamente como aparece acima.';

/**
 * «Apagar conta», the superadmin's alone (staff v1, readings chosen 14): the account and
 * everything of it go at once, for good. The person types the account's e-mail to confirm, so a
 * slip of the finger never erases anyone; «Desativar» stays the way that can be undone.
 */
export function EraseAccountDialog({ account, onDone, onCancel }: StatusDialogProps) {
  const updateCache = useAccountCache();
  const [typed, setTyped] = useState('');
  const [mismatch, setMismatch] = useState(false);
  const mutation = useMutation({
    mutationFn: () => adminApi.eraseAccount(account.id),
    onSuccess: () => {
      updateCache(null);
      onDone(`Conta de ${personName(account)} apagada.`);
    },
    onError: () => {
      updateCache(null);
    },
    gcTime: 0,
  });

  return (
    <ConfirmDialog
      title={`Apagar de vez a conta de ${personName(account)}?`}
      message="A conta some na hora, com tudo o que é dela: perfil, diários, mensagens, discussões, fotos e cargos. Não dá para desfazer. Para só tirar o acesso, use «Desativar»."
      confirmLabel="Apagar de vez"
      tone="danger"
      pendingLabel="Apagando…"
      pending={mutation.isPending}
      error={
        mutation.isError
          ? adminFailureMessage(mutation.error, {
              self: 'Você não pode apagar a sua própria conta por aqui.',
              targetIsAdmin: 'A conta do superadmin não pode ser apagada.',
              forbidden: 'Só o superadmin pode apagar contas.',
              notFound: 'Esta conta já não existe.',
            })
          : undefined
      }
      onConfirm={() => {
        if (typed.trim().toLowerCase() !== account.email) {
          setMismatch(true);
          return;
        }
        mutation.mutate();
      }}
      onCancel={onCancel}
    >
      <TextField need="required"
        label={`Para confirmar, digite ${account.email}`}
        name="confirmEmail"
        autoComplete="off"
        value={typed}
        onChange={(event) => {
          setTyped(event.currentTarget.value);
          setMismatch(false);
        }}
        error={mismatch ? eraseMismatch : undefined}
        errorMessages={[eraseMismatch]}
      />
    </ConfirmDialog>
  );
}

