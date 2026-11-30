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
      readonly personName: string;
      readonly password: string;
      readonly accountInactive: boolean;
    };

interface PeopleDialogsProps {
  readonly dialog: PeopleDialog;
  readonly roles: readonly AdminRole[];
  readonly refetchAccount: (id: string) => Promise<AdminAccount | undefined>;
  /** Opens the next dialog: the temporary password after a create or a reset. */
  readonly onOpen: (dialog: PeopleDialog) => void;
  /** Closes the dialog after a confirmed write, with the page's status text. */
  readonly onDone: (status: string) => void;
  readonly onClose: () => void;
}

/**
 * Renders the open dialog. A temporary password moves from the write's answer straight into
 * the `password` dialog's state here, and is gone once that dialog closes.
 */
export function PeopleDialogs({ dialog, roles, refetchAccount, onOpen, onDone, onClose }: PeopleDialogsProps) {
  switch (dialog.kind) {
    case 'create':
      return (
        <CreateAccountDialog
          roles={roles}
          onCreated={(account, password) => {
            onOpen({ kind: 'password', personName: personName(account), password, accountInactive: false });
          }}
          onCancel={onClose}
        />
      );
    case 'password':
      return (
        <TemporaryPasswordDialog
          personName={dialog.personName}
          password={dialog.password}
          accountInactive={dialog.accountInactive}
          onClose={onClose}
        />
      );
    case 'rename':
      return <RenameAccountDialog account={dialog.account} onDone={onDone} onCancel={onClose} />;
    case 'roles':
      return (
        <AccountRolesDialog
          account={dialog.account}
          roles={roles}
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
