import type { AdminAccount, AdminRole } from '../api/adminContract';
import { DeactivateDialog, ReactivateDialog, ResetPasswordDialog } from './AccountActionDialogs';
import { AccountRolesDialog } from './AccountRolesDialog';
import type { AccountAction } from './AccountsTable';
import { CreateAccountDialog } from './CreateAccountDialog';
import { RenameAccountDialog } from './RenameAccountDialog';
import { personName } from './useAccountCache';

/** The one dialog the people page has open, if any. */
export type PeopleDialog = { readonly kind: 'create' } | { readonly kind: AccountAction; readonly account: AdminAccount };

interface PeopleDialogsProps {
  readonly dialog: PeopleDialog;
  /** The roles, already read: no dialog opens before them, so a role set is never sent from an empty list. */
  readonly roles: readonly AdminRole[];
  /** The signed-in admin's own account, whose roles dialog warns about losing «Gestão». */
  readonly ownId: string;
  readonly refetchAccount: (id: string) => Promise<AdminAccount | undefined>;
  /** Closes the dialog after a confirmed write, with the page's status text. */
  readonly onDone: (status: string) => void;
  readonly onClose: () => void;
}

/**
 * Renders the open dialog. No password ever passes through the panel: a new account gets an
 * invite and a reset a recovery e-mail, and the page's status says where it went.
 */
export function PeopleDialogs({ dialog, roles, ownId, refetchAccount, onDone, onClose }: PeopleDialogsProps) {
  switch (dialog.kind) {
    case 'create':
      return (
        <CreateAccountDialog
          roles={roles}
          onCreated={(account) => {
            onDone(`Conta de ${personName(account)} criada. Convite enviado para ${account.email}.`);
          }}
          onCancel={onClose}
        />
      );
    case 'rename':
      return <RenameAccountDialog account={dialog.account} onDone={onDone} onCancel={onClose} />;
    case 'roles':
      return (
        <AccountRolesDialog
          account={dialog.account}
          roles={roles}
          own={dialog.account.id === ownId}
          refetchAccount={() => refetchAccount(dialog.account.id)}
          onDone={onDone}
          onCancel={onClose}
        />
      );
    case 'deactivate':
      return <DeactivateDialog account={dialog.account} onDone={onDone} onCancel={onClose} />;
    case 'reactivate':
      return <ReactivateDialog account={dialog.account} onDone={onDone} onCancel={onClose} />;
    case 'reset':
      return (
        <ResetPasswordDialog
          account={dialog.account}
          onSent={() => {
            onDone(`E-mail para criar uma nova senha enviado para ${dialog.account.email}.`);
          }}
          onCancel={onClose}
        />
      );
  }
}
