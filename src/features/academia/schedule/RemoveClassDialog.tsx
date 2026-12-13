import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type RefObject, useRef } from 'react';

import { ConfirmDialog } from '../../../components/ConfirmDialog';
import {
  dropScheduledClass,
  isGone,
  refreshLiveClasses,
  scheduleApi,
  scheduleFailureMessage,
  scheduleFailureMessages,
} from './scheduleApi';
import type { ScheduledClass } from './scheduleContract';

/** Before its start a class is cancelled; once it runs it is ended. */
export type RemovalKind = 'cancel' | 'end';

interface Removal {
  readonly send: (id: string) => Promise<null>;
  readonly title: (classTitle: string) => string;
  readonly message: string;
  readonly confirmLabel: string;
  readonly pendingLabel: string;
  readonly done: string;
}

const removals: Readonly<Record<RemovalKind, Removal>> = {
  cancel: {
    send: scheduleApi.cancel,
    title: (classTitle) => `Cancelar a aula «${classTitle}»?`,
    message:
      'A aula sai da lista, a reunião é apagada do Zoom e ninguém mais consegue entrar. Os alunos não recebem aviso por e-mail.',
    confirmLabel: 'Cancelar aula',
    pendingLabel: 'Cancelando…',
    done: 'Aula cancelada.',
  },
  end: {
    send: scheduleApi.end,
    title: (classTitle) => `Encerrar a aula «${classTitle}»?`,
    message: 'A aula termina agora para todos e sai da agenda. Não dá para abrir de novo.',
    confirmLabel: 'Encerrar aula',
    pendingLabel: 'Encerrando…',
    done: 'Aula encerrada.',
  },
};

interface RemoveClassDialogProps {
  readonly kind: RemovalKind;
  readonly liveClass: ScheduledClass;
  /** Where focus goes, since the button that opened this goes away with the class. */
  readonly afterGoneRef: RefObject<HTMLElement | null>;
  readonly onDone: (status: string) => void;
  readonly onCancel: () => void;
}

/** «Cancelar aula» and «Encerrar aula» ask first: both take the class off the schedule for good. */
export function RemoveClassDialog({ kind, liveClass, afterGoneRef, onDone, onCancel }: RemoveClassDialogProps) {
  const queryClient = useQueryClient();
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const { send, title, message, confirmLabel, pendingLabel, done } = removals[kind];
  const removal = useMutation({
    mutationFn: () => send(liveClass.id),
    onSuccess: () => {
      returnFocusRef.current = afterGoneRef.current;
      dropScheduledClass(queryClient, liveClass.id);
    },
    onError: (error) => {
      if (isGone(error)) {
        returnFocusRef.current = afterGoneRef.current;
      }
      refreshLiveClasses(queryClient);
    },
    gcTime: 0,
  });

  return (
    <ConfirmDialog
      title={title(liveClass.title)}
      message={message}
      confirmLabel={confirmLabel}
      pendingLabel={pendingLabel}
      cancelLabel="Voltar"
      tone="danger"
      pending={removal.isPending}
      error={removal.isError ? scheduleFailureMessage(removal.error) : undefined}
      errorMessages={scheduleFailureMessages}
      onConfirm={() => {
        // Only while the page is open: who left it meanwhile is never brought back.
        removal.mutate(undefined, {
          onSuccess: () => {
            onDone(done);
          },
        });
      }}
      onCancel={onCancel}
      returnFocusRef={returnFocusRef}
    />
  );
}
