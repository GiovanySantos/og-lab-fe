import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type RefObject, useId, useRef } from 'react';

import { Button } from '../../../components/Button';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { Dialog } from '../../../components/Dialog';
import { TextLink } from '../../../components/TextLink';
import { formatLiveDate } from '../../academia/formatLiveDate';
import { adminApi, adminKeys } from '../api/adminApi';
import type { AdminLiveClass, AdminRole } from '../api/adminContract';
import { adminFailureMessage, adminRefusal } from '../api/adminErrors';
import { gestaoPaths } from '../gestaoPaths';
import { classesGuardedBy } from '../roleSets';

interface DeleteRoleDialogProps {
  readonly role: AdminRole;
  /**
   * Every not-ended class, as «Acesso às aulas ao vivo» shows them, or `undefined` while that
   * list has not arrived: the server's own check then stands alone.
   */
  readonly liveClasses: readonly AdminLiveClass[] | undefined;
  /**
   * Empty until the deletion succeeds; the page then points it at a control that stays, since
   * the role's row, and the button that opened this dialog, go away.
   */
  readonly afterDeleteFocusRef: RefObject<HTMLElement | null>;
  readonly onDone: (status: string) => void;
  readonly onCancel: () => void;
}

function peopleImpact(count: number): string {
  if (count === 0) {
    return 'Nenhuma pessoa perde este cargo';
  }
  return count === 1 ? '1 pessoa perde este cargo' : `${String(count)} pessoas perdem este cargo`;
}

function classesImpact(count: number): string {
  if (count === 0) {
    return 'nenhuma aula ao vivo deixa de exigi-lo';
  }
  return count === 1 ? '1 aula ao vivo deixa de exigi-lo' : `${String(count)} aulas ao vivo deixam de exigi-lo`;
}

/**
 * «Excluir» a role, with its impact in numbers (spec «Screens»). When a class would be left with
 * no role, the deletion is refused before any request and the dialog names those classes; a
 * refusal from the server (409 `role-guards-live.json`, a class changed meanwhile) shows the
 * same, from the list read again.
 */
export function DeleteRoleDialog({ role, liveClasses, afterDeleteFocusRef, onDone, onCancel }: DeleteRoleDialogProps) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => adminApi.deleteRole(role.id),
    onSuccess: () => {
      onDone(`Cargo ${role.name} excluído.`);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: adminKeys.all });
    },
    gcTime: 0,
  });
  const guarded = classesGuardedBy(role.id, liveClasses ?? []);

  if (guarded.length > 0 || adminRefusal(mutation.error) === 'roleGuardsLive') {
    return <GuardedClassesDialog role={role} classes={guarded} onClose={onCancel} />;
  }

  return (
    <ConfirmDialog
      title={`Excluir o cargo ${role.name}?`}
      message={`${peopleImpact(role.accountCount)} e ${classesImpact(role.liveClassCount)}.`}
      confirmLabel="Excluir"
      tone="danger"
      pendingLabel="Excluindo…"
      pending={mutation.isPending}
      error={mutation.isError ? adminFailureMessage(mutation.error) : undefined}
      returnFocusRef={afterDeleteFocusRef}
      onConfirm={() => {
        mutation.mutate();
      }}
      onCancel={onCancel}
    />
  );
}

/**
 * Why the deletion cannot go on. The classes come from the list on screen; when the server
 * refused before that list names any (it changed meanwhile, or had not arrived), the sentence
 * stays neutral until the list read again names them.
 */
function guardMessage(count: number): string {
  if (count === 0) {
    return 'Este cargo é o único de uma aula ao vivo que ainda não terminou: sem ele, a aula ficaria aberta a todas as contas ativas. Mude o acesso antes de excluir o cargo.';
  }
  return `Sem este cargo, ${count === 1 ? 'esta aula ao vivo ficaria aberta' : 'estas aulas ao vivo ficariam abertas'} a todas as contas ativas. Mude o acesso antes de excluir o cargo.`;
}

interface GuardedClassesDialogProps {
  readonly role: AdminRole;
  readonly classes: readonly AdminLiveClass[];
  readonly onClose: () => void;
}

function GuardedClassesDialog({ role, classes, onClose }: GuardedClassesDialogProps) {
  const messageId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);

  return (
    <Dialog
      title={`Não é possível excluir o cargo ${role.name}`}
      describedBy={messageId}
      onDismiss={onClose}
      initialFocusRef={closeRef}
    >
      <p id={messageId} className="mt-4">
        {guardMessage(classes.length)}
      </p>
      {classes.length > 0 && (
        <ul className="mt-4 list-disc pl-6">
          {classes.map((liveClass) => (
            <li key={liveClass.id}>
              {liveClass.title} · <time dateTime={liveClass.startsAt}>{formatLiveDate(liveClass.startsAt)}</time>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Button ref={closeRef} variant="secondary" onClick={onClose}>
          Fechar
        </Button>
        <TextLink to={gestaoPaths.liveClasses}>Ir para Acesso às aulas ao vivo</TextLink>
      </div>
    </Dialog>
  );
}
