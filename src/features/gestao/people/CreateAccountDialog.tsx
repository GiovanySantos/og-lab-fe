import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { FormDialog } from '../../../components/FormDialog';
import { TextField } from '../../../components/TextField';
import { reportFirstInvalid, useFieldAlert } from '../../../components/useFieldAlert';
import { type NewAccount, adminApi } from '../api/adminApi';
import type { AdminAccount, AdminRole } from '../api/adminContract';
import { adminFailureMessage } from '../api/adminErrors';
import { displayNameError, emailError, normalizeEmail, normalizeName, readText } from '../inputRules';
import { RoleCheckboxes, adminHint } from '../RoleCheckboxes';
import { toRoleIds, toggled } from '../roleSets';
import { useAccountCache } from './useAccountCache';

interface CreateAccountDialogProps {
  readonly roles: readonly AdminRole[];
  /** Hands over the new account and its temporary password, which never reaches the mutation's data. */
  readonly onCreated: (account: AdminAccount, temporaryPassword: string) => void;
  readonly onCancel: () => void;
}

interface FieldErrors {
  readonly displayName: string | undefined;
  readonly email: string | undefined;
}

/** «Nova pessoa»: name, e-mail and roles. The account is created confirmed, with a temporary password. */
export function CreateAccountDialog({ roles, onCreated, onCancel }: CreateAccountDialogProps) {
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<FieldErrors>({ displayName: undefined, email: undefined });
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const fieldAlert = useFieldAlert();
  const updateCache = useAccountCache();
  const mutation = useMutation({
    mutationFn: async (account: NewAccount): Promise<void> => {
      const created = await adminApi.createAccount(account);
      onCreated(created.account, created.temporaryPassword);
    },
    onSettled: () => {
      updateCache(null, true);
    },
    gcTime: 0,
  });

  const submit = (form: FormData) => {
    const displayName = readText(form, 'displayName');
    const email = readText(form, 'email');
    const next: FieldErrors = { displayName: displayNameError(displayName), email: emailError(email) };

    mutation.reset();
    flushSync(() => {
      setErrors(next);
      fieldAlert.clear();
    });

    const failed = reportFirstInvalid(
      [
        { input: nameRef.current, error: next.displayName },
        { input: emailRef.current, error: next.email },
      ],
      fieldAlert.announceLater,
    );

    if (!failed) {
      mutation.mutate({ email: normalizeEmail(email), displayName: normalizeName(displayName), roleIds: toRoleIds(selected) });
    }
  };

  return (
    <FormDialog
      title="Nova pessoa"
      submitLabel="Criar conta"
      pendingLabel="Criando…"
      pending={mutation.isPending}
      error={mutation.isError ? adminFailureMessage(mutation.error) : undefined}
      fieldAlert={fieldAlert.text}
      onSubmit={submit}
      onCancel={onCancel}
      initialFocusRef={nameRef}
    >
      <TextField ref={nameRef} label="Nome" name="displayName" autoComplete="off" required error={errors.displayName} />
      <TextField
        ref={emailRef}
        label="E-mail"
        name="email"
        type="email"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        required
        error={errors.email}
      />
      <RoleCheckboxes
        legend="Cargos"
        roles={roles}
        selected={selected}
        adminHint={adminHint}
        onChange={(roleId, checked) => {
          setSelected((current) => toggled(current, roleId, checked));
        }}
      />
    </FormDialog>
  );
}
