import type { AdminAccount, AdminLiveClass, AdminRole } from '../api/adminContract';
import { CreateAccountDialog } from './CreateAccountDialog';
import { PersonDialog } from './PersonDialog';
import { personName } from './useAccountCache';

/** The people dialog a screen has open, if any: «Nova pessoa» or a person's record. */
export type PeopleDialog = { readonly kind: 'create' } | { readonly kind: 'person'; readonly account: AdminAccount };

interface PeopleDialogsProps {
  readonly dialog: PeopleDialog;
  /** The roles, already read: no dialog opens before them, so a role set is never sent from an empty list. */
  readonly roles: readonly AdminRole[];
  /** Every class that has not ended, for «Aulas ao vivo que vê»; `undefined` while not there. */
  readonly liveClasses: readonly AdminLiveClass[] | undefined;
  /** The signed-in admin's own account. */
  readonly ownId: string;
  /** The signed-in admin is the superadmin (`GET /admin/me`). */
  readonly superadmin: boolean;
  readonly refetchAccount: (id: string) => Promise<AdminAccount | undefined>;
  /** Closes the dialog after a confirmed write, with the screen's status text. */
  readonly onDone: (status: string) => void;
  readonly onClose: () => void;
}

/**
 * Renders the open dialog. No password ever passes through the panel: a new account gets an
 * invite and a reset a recovery e-mail, and the screen's status says where it went.
 */
export function PeopleDialogs({
  dialog,
  roles,
  liveClasses,
  ownId,
  superadmin,
  refetchAccount,
  onDone,
  onClose,
}: PeopleDialogsProps) {
  if (dialog.kind === 'create') {
    return (
      <CreateAccountDialog
        roles={roles}
        onCreated={(account) => {
          onDone(`Conta de ${personName(account)} criada. Convite enviado para ${account.email}.`);
        }}
        onCancel={onClose}
      />
    );
  }
  return (
    <PersonDialog
      account={dialog.account}
      roles={roles}
      liveClasses={liveClasses}
      own={dialog.account.id === ownId}
      superadmin={superadmin}
      refetchAccount={() => refetchAccount(dialog.account.id)}
      onDone={onDone}
      onCancel={onClose}
    />
  );
}
