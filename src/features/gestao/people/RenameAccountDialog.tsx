import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { FormDialog } from '../../../components/FormDialog';
import { TextField } from '../../../components/TextField';
import { reportFirstInvalid, useFieldAlert } from '../../../components/useFieldAlert';
import { adminApi } from '../api/adminApi';
import type { AdminAccount } from '../api/adminContract';
import { adminFailureMessage } from '../api/adminErrors';
import { displayNameError, normalizeName, readText } from '../inputRules';
import { personName, useAccountCache } from './useAccountCache';

interface RenameAccountDialogProps {
  readonly account: AdminAccount;
  readonly onDone: (status: string) => void;
  readonly onCancel: () => void;
}

/** «Editar nome»: the name Zoom and the screens show. A rename reaches the person's own screens after their next refresh. */
export function RenameAccountDialog({ account, onDone, onCancel }: RenameAccountDialogProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const fieldAlert = useFieldAlert();
  const updateCache = useAccountCache();
  const mutation = useMutation({
    mutationFn: (displayName: string) => adminApi.renameAccount(account.id, displayName),
    onSuccess: (renamed) => {
      updateCache(renamed);
      onDone(`Nome atualizado: ${personName(renamed)}.`);
    },
    onError: () => {
      // A 404 means the list is out of date; reading it again is harmless after any failure.
      updateCache(null);
    },
    gcTime: 0,
  });

  const submit = (form: FormData) => {
    const value = readText(form, 'displayName');
    const error = displayNameError(value);

    mutation.reset();
    flushSync(() => {
      setFieldError(error);
      fieldAlert.clear();
    });
    if (!reportFirstInvalid([{ input: inputRef.current, error }], fieldAlert.announceLater)) {
      mutation.mutate(normalizeName(value));
    }
  };

  return (
    <FormDialog
      title={`Editar nome de ${personName(account)}`}
      submitLabel="Salvar"
      pendingLabel="Salvando…"
      pending={mutation.isPending}
      error={mutation.isError ? adminFailureMessage(mutation.error) : undefined}
      fieldAlert={fieldAlert.text}
      onSubmit={submit}
      onCancel={onCancel}
      initialFocusRef={inputRef}
    >
      <TextField
        ref={inputRef}
        label="Nome"
        name="displayName"
        defaultValue={account.displayName ?? ''}
        autoComplete="off"
        required
        hint="O novo nome aparece para a pessoa em até 1 hora."
        error={fieldError}
      />
    </FormDialog>
  );
}
