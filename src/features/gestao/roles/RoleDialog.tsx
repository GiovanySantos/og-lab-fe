import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type RefObject, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { Button } from '../../../components/Button';
import { Dialog } from '../../../components/Dialog';
import { FormDialog } from '../../../components/FormDialog';
import { TextField } from '../../../components/TextField';
import { reportFirstInvalid, useFieldAlert } from '../../../components/useFieldAlert';
import { adminApi, adminKeys } from '../api/adminApi';
import type { AdminLiveClass, AdminRole } from '../api/adminContract';
import { adminFailureMessage } from '../api/adminErrors';
import { normalizeName, readText, roleNameError } from '../inputRules';
import { byStart, classesUsing } from '../roleSets';
import { DeleteRoleDialog } from './DeleteRoleDialog';

interface RoleDialogProps {
  /** The role whose chip was chosen; without one, «Novo cargo». */
  readonly role?: AdminRole | undefined;
  /** Every class that has not ended, or `undefined` while that list is not there. */
  readonly liveClasses: readonly AdminLiveClass[] | undefined;
  /**
   * Where focus goes once the role is deleted, since its chip, which opened this dialog, goes
   * away: «Novo cargo».
   */
  readonly deletedFocusRef: RefObject<HTMLElement | null>;
  readonly onDone: (status: string) => void;
  readonly onCancel: () => void;
  /** Opens «Acesso às aulas ao vivo» in place of this dialog (from a refused deletion). */
  readonly onEditAccess: () => void;
}

/** «18 pessoas têm este cargo.» */
function peopleLine(count: number): string {
  if (count === 0) {
    return 'Nenhuma pessoa tem este cargo.';
  }
  return count === 1 ? '1 pessoa tem este cargo.' : `${String(count)} pessoas têm este cargo.`;
}

/** «2 aulas ao vivo usam este cargo: A, B.», from the list on screen when it is there. */
function classesLine(role: AdminRole, liveClasses: readonly AdminLiveClass[] | undefined): string {
  const using = liveClasses === undefined ? undefined : byStart(classesUsing(role.id, liveClasses));
  const count = using?.length ?? role.liveClassCount;

  if (count === 0) {
    return 'Nenhuma aula ao vivo usa este cargo.';
  }

  const titles = using === undefined ? '.' : `: ${using.map((liveClass) => liveClass.title).join(', ')}.`;
  return count === 1 ? `1 aula ao vivo usa este cargo${titles}` : `${String(count)} aulas ao vivo usam este cargo${titles}`;
}

/**
 * «Cargo» (M5): opened from a role's chip on the panel. Its name, which «Salvar nome» renames
 * (names are unique whatever their letter case, L5), how many people have it and which live
 * classes use it, and «Excluir cargo», confirmed in its own dialog over this one; a deletion
 * that would leave a class with no role is refused there before any request (M6). «Novo cargo»
 * is the same dialog, empty. The system role `admin` only shows its numbers.
 */
export function RoleDialog({ role, liveClasses, deletedFocusRef, onDone, onCancel, onEditAccess }: RoleDialogProps) {
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const factsId = useId();
  const afterDeleteFocus = useRef<HTMLElement | null>(null);
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const [deleting, setDeleting] = useState(false);
  const fieldAlert = useFieldAlert();
  const mutation = useMutation({
    mutationFn: (name: string) => (role === undefined ? adminApi.createRole(name) : adminApi.renameRole(role.id, name)),
    onSuccess: (saved) => {
      onDone(role === undefined ? `Cargo ${saved.name} criado.` : `Cargo renomeado: ${saved.name}.`);
    },
    onSettled: () => {
      // Every staff list names roles: the people's rows and the live classes' rules.
      void queryClient.invalidateQueries({ queryKey: adminKeys.all });
    },
    gcTime: 0,
  });

  if (role?.isSystem === true) {
    return <SystemRoleDialog role={role} liveClasses={liveClasses} onClose={onCancel} />;
  }

  const submit = (form: FormData) => {
    const value = readText(form, 'name');
    const error = roleNameError(value);

    mutation.reset();
    flushSync(() => {
      setFieldError(error);
      fieldAlert.clear();
    });
    if (reportFirstInvalid([{ input: inputRef.current, error }], fieldAlert.announceLater)) {
      return;
    }
    if (role !== undefined && normalizeName(value) === role.name) {
      onCancel();
      return;
    }
    mutation.mutate(normalizeName(value));
  };

  return (
    <>
      <FormDialog
        title={role === undefined ? 'Novo cargo' : `Cargo ${role.name}`}
        describedBy={role === undefined ? undefined : factsId}
        submitLabel={role === undefined ? 'Criar cargo' : 'Salvar nome'}
        pendingLabel={role === undefined ? 'Criando…' : 'Salvando…'}
        pending={mutation.isPending}
        error={mutation.isError ? adminFailureMessage(mutation.error) : undefined}
        fieldAlert={fieldAlert.text}
        onSubmit={submit}
        onCancel={onCancel}
        initialFocusRef={inputRef}
        returnFocusRef={afterDeleteFocus}
      >
        <TextField need="required"
          ref={inputRef}
          label="Nome do cargo"
          name="name"
          defaultValue={role?.name ?? ''}
          autoComplete="off"
          required
          hint="Até 40 caracteres, como «Turma 2026»."
          error={fieldError}
        />
        {role !== undefined && (
          <>
            <div id={factsId} className="flex flex-col gap-1">
              <p>{peopleLine(role.accountCount)}</p>
              <p>{classesLine(role, liveClasses)}</p>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <Button
                variant="danger"
                onClick={() => {
                  setDeleting(true);
                }}
              >
                Excluir cargo
              </Button>
              <p className="text-sm text-green-gray">Pede confirmação antes.</p>
            </div>
          </>
        )}
      </FormDialog>
      {role !== undefined && deleting && (
        <DeleteRoleDialog
          role={role}
          liveClasses={liveClasses}
          afterDeleteFocusRef={afterDeleteFocus}
          onDone={(status) => {
            // The chip and «Excluir cargo» go away with the role; «Novo cargo» stays.
            afterDeleteFocus.current = deletedFocusRef.current;
            onDone(status);
          }}
          onCancel={() => {
            setDeleting(false);
          }}
          onEditAccess={onEditAccess}
        />
      )}
    </>
  );
}

interface SystemRoleDialogProps {
  readonly role: AdminRole;
  readonly liveClasses: readonly AdminLiveClass[] | undefined;
  readonly onClose: () => void;
}

/** The system role `admin`: its numbers and why it has no action. */
function SystemRoleDialog({ role, liveClasses, onClose }: SystemRoleDialogProps) {
  const factsId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);

  return (
    <Dialog
      title={`Cargo ${role.name}`}
      describedBy={factsId}
      onDismiss={onClose}
      initialFocusRef={closeRef}
      footer={
        <Button ref={closeRef} variant="secondary" onClick={onClose}>
          Fechar
        </Button>
      }
    >
      <div id={factsId} className="mt-4 flex flex-col gap-1">
        <p>Cargo do sistema: dá acesso à Gestão e não pode ser renomeado nem excluído.</p>
        <p>{peopleLine(role.accountCount)}</p>
        <p>{classesLine(role, liveClasses)}</p>
      </div>
    </Dialog>
  );
}
