import type { AdminAccount, AdminRole } from '../api/adminContract';
import { TemporaryPasswordDialog } from '../TemporaryPasswordDialog';
import { DeactivateDialog, ReactivateDialog, ResetPasswordDialog } from './AccountActionDialogs';
import { AccountRolesDialog } from './AccountRolesDialog';
import type { AccountAction } from './AccountsTable';
import { CreateAccountDialog } from './CreateAccountDialog';
import { RenameAccountDialog } from './RenameAccountDialog';
import { personName } from './useAccountCache';

/** The one dialog the people page has open, if any. */
export type PeopleDialog =
  | { readonly kind: 'create' }
  | { readonly kind: AccountAction; readonly account: AdminAccount }
  | {
      readonly kind: 'password';
      /** What gave the password: a new account or a reset; it words the page's status after it. */
      readonly reason: 'created' | 'reset';
      readonly personName: string;
      readonly password: string;
      readonly accountInactive: boolean;
    };

interface PeopleDialogsProps {
  readonly dialog: PeopleDialog;
  /** The roles, already read: no dialog opens before them, so a role set is never sent from an empty list. */
  readonly roles: readonly AdminRole[];
  /** The signed-in admin's own account, whose roles dialog warns about losing «Gestão». */
  readonly ownId: string;
  readonly refetchAccount: (id: string) => Promise<AdminAccount | undefined>;
  /** Opens the next dialog: the temporary password after a create or a reset. */
  readonly onOpen: (dialog: PeopleDialog) => void;
  /** Closes the dialog after a confirmed write, with the page's status text. */
  readonly onDone: (status: string) => void;
  readonly onClose: () => void;
}

/**
 * Renders the open dialog. A temporary password moves from the write's answer straight into
 * the `password` dialog's state here, and is gone once that dialog closes; only then does the
 * page's status say what happened, so it never talks over the password.
 */
export function PeopleDialogs({ dialog, roles, ownId, refetchAccount, onOpen, onDone, onClose }: PeopleDialogsProps) {
  switch (dialog.kind) {
    case 'create':
      return (
        <CreateAccountDialog
          roles={roles}
          onCreated={(account, password) => {
            onOpen({ kind: 'password', reason: 'created', personName: personName(account), password, accountInactive: false });
          }}
          onCancel={onClose}
        />
      );
    case 'password':
      return (
        <TemporaryPasswordDialog
          created={dialog.reason === 'created'}
          personName={dialog.personName}
          password={dialog.password}
          accountInactive={dialog.accountInactive}
          onClose={() => {
            onDone(
              dialog.reason === 'created'
                ? `Conta de ${dialog.personName} criada.`
                : `Senha de ${dialog.personName} redefinida.`,
            );
          }}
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
          onPassword={(password) => {
            onOpen({
              kind: 'password',
              reason: 'reset',
              personName: personName(dialog.account),
              password,
              accountInactive: dialog.account.status === 'inactive',
            });
          }}
          onCancel={onClose}
        />
      );
  }
}
