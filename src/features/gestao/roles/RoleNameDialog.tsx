import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { FormDialog } from '../../../components/FormDialog';
import { TextField } from '../../../components/TextField';
import { reportFirstInvalid, useFieldAlert } from '../../../components/useFieldAlert';
import { adminApi, adminKeys } from '../api/adminApi';
import type { AdminRole } from '../api/adminContract';
import { adminFailureMessage } from '../api/adminErrors';
import { normalizeName, readText, roleNameError } from '../inputRules';

interface RoleNameDialogProps {
  /** The role to rename; without one, «Novo cargo». */
  readonly role?: AdminRole | undefined;
  readonly onDone: (status: string) => void;
  readonly onCancel: () => void;
}

/** «Novo cargo» and «Renomear»: names are unique whatever their letter case (L5). */
export function RoleNameDialog({ role, onDone, onCancel }: RoleNameDialogProps) {
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const fieldAlert = useFieldAlert();
  const mutation = useMutation({
    mutationFn: (name: string) => (role === undefined ? adminApi.createRole(name) : adminApi.renameRole(role.id, name)),
    onSuccess: (saved) => {
      onDone(role === undefined ? `Cargo ${saved.name} criado.` : `Cargo renomeado: ${saved.name}.`);
    },
    onSettled: () => {
      // Every staff list names roles: the people's «Cargos» column and the live classes' rules.
      void queryClient.invalidateQueries({ queryKey: adminKeys.all });
    },
    gcTime: 0,
  });

  const submit = (form: FormData) => {
    const value = readText(form, 'name');
    const error = roleNameError(value);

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
      title={role === undefined ? 'Novo cargo' : `Renomear o cargo ${role.name}`}
      submitLabel={role === undefined ? 'Criar cargo' : 'Salvar'}
      pendingLabel={role === undefined ? 'Criando…' : 'Salvando…'}
      pending={mutation.isPending}
      error={mutation.isError ? adminFailureMessage(mutation.error) : undefined}
      fieldAlert={fieldAlert.text}
      onSubmit={submit}
      onCancel={onCancel}
      initialFocusRef={inputRef}
    >
      <TextField
        ref={inputRef}
        label="Nome do cargo"
        name="name"
        defaultValue={role?.name ?? ''}
        autoComplete="off"
        required
        hint="Até 40 caracteres, como «Turma 2026»."
        error={fieldError}
      />
    </FormDialog>
  );
}
