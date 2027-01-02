import { useMutation } from '@tanstack/react-query';
import { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { Button } from '../../../components/Button';
import { FormDialog } from '../../../components/FormDialog';
import { TextField } from '../../../components/TextField';
import { reportFirstInvalid, useFieldAlert } from '../../../components/useFieldAlert';
import { type RoleSetChange, adminApi } from '../api/adminApi';
import { type AdminAccount, type AdminLiveClass, type AdminRole, adminRoleId, superadminRoleId } from '../api/adminContract';
import { adminFailureMessage, adminRefusal, staleMessage } from '../api/adminErrors';
import { displayNameError, normalizeName, readText } from '../inputRules';
import { formatReportInstant } from '../reports/reportFormat';
import { RoleCheckboxes, adminHint, ownAdminHint } from '../RoleCheckboxes';
import { byStart, classesSeenWith, roleSetKey, toRoleIds, toggled } from '../roleSets';
import { DeactivateDialog, EraseAccountDialog, ReactivateDialog, ResetPasswordDialog } from './AccountActionDialogs';
import { AccountStatusChip } from './AccountList';
import { personName, useAccountCache } from './useAccountCache';
import { AccountSecondFactor } from '../../secondFactor/AccountSecondFactor';

interface PersonDialogProps {
  readonly account: AdminAccount;
  /** The roles, already read: the dialog never opens before them. */
  readonly roles: readonly AdminRole[];
  /** Every class that has not ended, or `undefined` while that list is not there. */
  readonly liveClasses: readonly AdminLiveClass[] | undefined;
  /** The signed-in admin's own account: no «Redefinir senha» or «Desativar», and a warning on `admin`. */
  readonly own: boolean;
  /** The signed-in admin is the superadmin (`GET /admin/me`): it acts on other admins and erases accounts. */
  readonly superadmin: boolean;
  /** Reads the list again and returns this account as it is now, or `undefined` when it left the page. */
  readonly refetchAccount: () => Promise<AdminAccount | undefined>;
  /** After a confirmed write, with the screen's status text; the dialog closes. */
  readonly onDone: (status: string) => void;
  readonly onCancel: () => void;
}

/** What one «Salvar alterações» sends: the new name, the new role set, or both. */
interface PersonChange {
  readonly displayName: string | null;
  readonly roles: RoleSetChange | null;
}

type AccountAction = 'deactivate' | 'reactivate' | 'reset' | 'erase';

/**
 * «Pessoa» (M3): a person's record, opened from their row. The name and the roles in one form,
 * saved with one «Salvar alterações» that sends up to two writes, the name first
 * (`PATCH /admin/accounts/{id}`), then the roles (`PUT …/roles` with the set this dialog showed,
 * M3); a 409 `stale.json` on the roles shows the current set with «Os cargos mudaram enquanto
 * você editava…». Beside them, the live classes the person sees and the account's actions,
 * «Redefinir senha» and «Desativar» (or «Reativar»), each confirmed in its own dialog over this
 * one. On the admin's own account and on another admin's, those two are not offered: the
 * server refuses both (`self`, `target-is-admin`). The superadmin (staff v1, readings chosen 13
 * and 14) gets them on the other admins too, plus «Apagar conta» on every account but its own;
 * nobody gets any of them on the superadmin's account, whose roles stay as they are.
 */
export function PersonDialog({
  account,
  roles,
  liveClasses,
  own,
  superadmin,
  refetchAccount,
  onDone,
  onCancel,
}: PersonDialogProps) {
  const nameRef = useRef<HTMLInputElement>(null);
  const noteId = useId();
  const classesTitleId = useId();
  const accountTitleId = useId();
  const [savedName, setSavedName] = useState(account.displayName ?? '');
  const [shown, setShown] = useState<readonly string[]>(account.roleIds);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set(account.roleIds));
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [staleNotice, setStaleNotice] = useState(false);
  const [action, setAction] = useState<AccountAction | null>(null);
  const fieldAlert = useFieldAlert();
  const updateCache = useAccountCache();
  const mutation = useMutation({
    mutationFn: async (change: PersonChange): Promise<AdminAccount> => {
      let latest = account;

      if (change.displayName !== null) {
        latest = await adminApi.renameAccount(account.id, change.displayName);
        // Saved: a retry after a refusal of the roles does not send the name again.
        setSavedName(change.displayName);
        updateCache(latest);
      }
      if (change.roles !== null) {
        latest = await adminApi.setAccountRoles(account.id, change.roles);
      }
      return latest;
    },
    onSuccess: (saved, change) => {
      updateCache(saved, change.roles !== null);
      onDone(`Alterações de ${personName(saved)} salvas.`);
    },
    onError: async (error) => {
      if (adminRefusal(error) !== 'stale') {
        // A 404 means the list is out of date; reading it again is harmless after any failure.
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

  const submit = (form: FormData) => {
    const value = readText(form, 'displayName');
    const nameChanged = normalizeName(value) !== normalizeName(savedName);
    const error = nameChanged ? displayNameError(value) : undefined;
    const rolesChanged = roleSetKey(selected) !== roleSetKey(shown);

    mutation.reset();
    setStaleNotice(false);
    flushSync(() => {
      setNameError(error);
      fieldAlert.clear();
    });
    if (reportFirstInvalid([{ input: nameRef.current, error }], fieldAlert.announceLater)) {
      return;
    }
    if (!nameChanged && !rolesChanged) {
      onCancel();
      return;
    }
    mutation.mutate({
      displayName: nameChanged ? normalizeName(value) : null,
      roles: rolesChanged ? { roleIds: toRoleIds(selected), expectedRoleIds: [...shown] } : null,
    });
  };

  const targetSuperadmin = account.roleIds.includes(superadminRoleId);
  const targetAdmin = account.roleIds.includes(adminRoleId);
  const failure =
    mutation.isError && adminRefusal(mutation.error) !== 'stale'
      ? adminFailureMessage(mutation.error, {
          targetIsAdmin: targetSuperadmin
            ? 'Não é possível mudar a conta do superadmin.'
            : 'Não é possível tirar o cargo admin de outra conta de admin.',
          systemRole: 'O cargo superadmin só muda pelo operador do sistema, e quem o tem continua admin.',
        })
      : undefined;
  const active = account.status === 'active';
  const protectedAccount = own || targetSuperadmin || (targetAdmin && !superadmin);
  const protectedNote = own
    ? 'Sua conta: «Redefinir senha» e «Desativar» não se aplicam a ela.'
    : targetSuperadmin
      ? 'Conta do superadmin: ninguém muda, desativa ou apaga esta conta pela Gestão.'
      : 'Conta de admin: «Redefinir senha» e «Desativar» não se aplicam a ela.';
  const close = () => {
    setAction(null);
  };

  return (
    <>
      <FormDialog
        title={personName(account)}
        describedBy={noteId}
        size="lg"
        submitLabel="Salvar alterações"
        pendingLabel="Salvando…"
        pending={mutation.isPending}
        error={staleNotice && failure === undefined ? staleMessage : failure}
        fieldAlert={fieldAlert.text}
        onSubmit={submit}
        onCancel={onCancel}
        initialFocusRef={nameRef}
      >
        <p id={noteId} className="-mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-green-gray">
          <span className="wrap-anywhere">{account.email}</span>
          <AccountStatusChip active={active} />
          {account.mustChangePassword && <span className="text-og-gold">Troca de senha pendente</span>}
        </p>
        <div className="flex flex-col gap-6 md:grid md:grid-cols-2 md:gap-x-6">
          <div className="flex min-w-0 flex-col gap-6">
            <TextField need="required"
              ref={nameRef}
              label="Nome"
              name="displayName"
              defaultValue={account.displayName ?? ''}
              autoComplete="off"
              required
              hint="O novo nome aparece para a pessoa em até 1 hora."
              error={nameError}
            />
            <RoleCheckboxes
              legend="Cargos"
              roles={roles}
              selected={selected}
              adminHint={own ? ownAdminHint : adminHint}
              onChange={(roleId, checked) => {
                setSelected((current) => toggled(current, roleId, checked));
              }}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-6">
            <section aria-labelledby={classesTitleId} className="flex flex-col gap-2">
              <h3 id={classesTitleId} className="font-semibold">
                Aulas ao vivo que vê
              </h3>
              <SeenClasses active={active} roleIds={shown} liveClasses={liveClasses} />
            </section>
            <section aria-labelledby={accountTitleId} className="flex flex-col gap-2">
              <h3 id={accountTitleId} className="font-semibold">
                Conta
              </h3>
              {protectedAccount ? (
                <p className="text-sm text-green-gray">{protectedNote}</p>
              ) : (
                <>
                  <div className="flex flex-wrap gap-2.5">
                    <Button
                      variant="danger"
                      onClick={() => {
                        setAction('reset');
                      }}
                    >
                      Redefinir senha
                    </Button>
                    {active ? (
                      <Button
                        variant="danger"
                        onClick={() => {
                          setAction('deactivate');
                        }}
                      >
                        Desativar
                      </Button>
                    ) : (
                      <Button
                        variant="secondary"
                        onClick={() => {
                          setAction('reactivate');
                        }}
                      >
                        Reativar
                      </Button>
                    )}
                    {superadmin && (
                      <Button
                        variant="danger"
                        onClick={() => {
                          setAction('erase');
                        }}
                      >
                        Apagar conta
                      </Button>
                    )}
                  </div>
                  <p className="text-sm text-green-gray">
                    {active
                      ? 'Cada uma pede confirmação antes. «Desativar» encerra as sessões da pessoa.'
                      : 'Cada uma pede confirmação antes.'}
                  </p>
                </>
              )}
            </section>
            {!own && targetAdmin && !targetSuperadmin && (
              <AccountSecondFactor accountId={account.id} name={personName(account)} onDone={onDone} />
            )}
          </div>
        </div>
      </FormDialog>
      {action === 'deactivate' && <DeactivateDialog account={account} onDone={onDone} onCancel={close} />}
      {action === 'reactivate' && <ReactivateDialog account={account} onDone={onDone} onCancel={close} />}
      {action === 'erase' && <EraseAccountDialog account={account} onDone={onDone} onCancel={close} />}
      {action === 'reset' && (
        <ResetPasswordDialog
          account={account}
          onSent={() => {
            onDone(`E-mail para criar uma nova senha enviado para ${account.email}.`);
          }}
          onCancel={close}
        />
      )}
    </>
  );
}

interface SeenClassesProps {
  readonly active: boolean;
  /** The person's roles as saved, not the boxes being edited. */
  readonly roleIds: readonly string[];
  readonly liveClasses: readonly AdminLiveClass[] | undefined;
}

/** The classes the person's saved roles open, each «título · dd/mm/aaaa HH:MM», «(aberta a todas)» when it has no role. */
function SeenClasses({ active, roleIds, liveClasses }: SeenClassesProps) {
  if (!active) {
    return <p className="text-sm text-green-gray">Conta inativa: não entra em nenhuma aula.</p>;
  }
  if (liveClasses === undefined) {
    return <p className="text-sm text-green-gray">As aulas ao vivo não foram carregadas.</p>;
  }

  const seen = byStart(classesSeenWith(roleIds, liveClasses));

  if (seen.length === 0) {
    return <p className="text-sm text-green-gray">Nenhuma aula ao vivo agendada para esta pessoa.</p>;
  }
  return (
    <ul className="flex flex-col gap-1 text-sm">
      {seen.map((liveClass) => (
        <li key={liveClass.id} className="wrap-break-word">
          {liveClass.title} · <time dateTime={liveClass.startsAt}>{formatReportInstant(liveClass.startsAt)}</time>
          {liveClass.roleIds.length === 0 && <span className="text-green-gray"> (aberta a todas)</span>}
        </li>
      ))}
    </ul>
  );
}
