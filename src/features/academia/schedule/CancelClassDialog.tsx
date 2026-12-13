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

interface CancelClassDialogProps {
  readonly liveClass: ScheduledClass;
  /** «Agendar aula», since the button that opened this goes away with the class. */
  readonly afterGoneRef: RefObject<HTMLElement | null>;
  readonly onDone: () => void;
  readonly onCancel: () => void;
}

/** «Cancelar aula» asks first: the class and its meeting go away, and nobody is told by e-mail. */
export function CancelClassDialog({ liveClass, afterGoneRef, onDone, onCancel }: CancelClassDialogProps) {
  const queryClient = useQueryClient();
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const cancel = useMutation({
    mutationFn: () => scheduleApi.cancel(liveClass.id),
    onSuccess: () => {
      returnFocusRef.current = afterGoneRef.current;
      dropScheduledClass(queryClient, liveClass.id);
      onDone();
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
      title={`Cancelar a aula «${liveClass.title}»?`}
      message="A aula sai da lista, a reunião é apagada do Zoom e ninguém mais consegue entrar. Os alunos não recebem aviso por e-mail."
      confirmLabel="Cancelar aula"
      pendingLabel="Cancelando…"
      cancelLabel="Voltar"
      tone="danger"
      pending={cancel.isPending}
      error={cancel.isError ? scheduleFailureMessage(cancel.error) : undefined}
      errorMessages={scheduleFailureMessages}
      onConfirm={() => {
        cancel.mutate();
      }}
      onCancel={onCancel}
      returnFocusRef={returnFocusRef}
    />
  );
}
