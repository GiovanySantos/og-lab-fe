import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type RefObject, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { ConfirmDialog } from '../../components/ConfirmDialog';
import { FormDialog } from '../../components/FormDialog';
import { TextAreaField } from '../../components/TextAreaField';
import { useToast } from '../../components/toastContext';
import { reportFirstInvalid, useFieldAlert } from '../../components/useFieldAlert';
import { diariesApi, diaryKeys, updateFeed } from './api/diariesApi';
import {
  type DiaryMessage,
  cleanText,
  diaryFailureMessage,
  diaryFailureMessages,
  isDiaryRefusal,
  messageMax,
  messageTextError,
  messageTextMessages,
} from './api/diariesContract';

interface MessageDialogProps {
  readonly diaryId: string;
  readonly message: DiaryMessage;
  readonly onClose: () => void;
}

/** «Editar mensagem»: the author's text in a long field; a saved edit shows «(editada)». */
export function EditMessageDialog({ diaryId, message, onClose }: MessageDialogProps) {
  const queryClient = useQueryClient();
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const fieldAlert = useFieldAlert();

  const save = useMutation({
    mutationFn: (text: string) => diariesApi.edit(diaryId, message.id, text),
    onSuccess: (edited) => {
      updateFeed(queryClient, diaryId, (messages) => messages.map((item) => (item.id === edited.id ? edited : item)));
      onClose();
    },
  });

  return (
    <FormDialog
      title="Editar mensagem"
      submitLabel="Salvar"
      pendingLabel="Salvando…"
      pending={save.isPending}
      error={save.isError ? diaryFailureMessage(save.error, 'message') : undefined}
      errorMessages={diaryFailureMessages}
      fieldAlert={fieldAlert.text}
      initialFocusRef={fieldRef}
      onCancel={onClose}
      onSubmit={(form) => {
        const value = form.get('text');
        const text = typeof value === 'string' ? value : '';
        // Beside a photo the text may be left empty (readings chosen 19).
        const refused = messageTextError(text, message.image !== null);

        save.reset();
        flushSync(() => {
          setFieldError(refused);
          fieldAlert.clear();
        });
        if (!reportFirstInvalid([{ input: fieldRef.current, error: refused }], fieldAlert.announceLater)) {
          save.mutate(cleanText(text));
        }
      }}
    >
      <TextAreaField need={message.image === null ? 'required' : 'optional'}
        ref={fieldRef}
        label="Mensagem"
        name="text"
        maxLength={messageMax}
        defaultValue={message.text}
        error={fieldError}
        errorMessages={messageTextMessages}
        sizeClassName="min-h-40"
      />
    </FormDialog>
  );
}

interface ConfirmMessageProps extends MessageDialogProps {
  /** Where focus goes when the message it came from is gone. */
  readonly returnFocusRef?: RefObject<HTMLElement | null>;
}

/** «Apagar esta mensagem?»: the message goes for good, with no placeholder in the feed. */
export function DeleteMessageDialog({ diaryId, message, onClose, returnFocusRef }: ConfirmMessageProps) {
  const queryClient = useQueryClient();
  const showToast = useToast();

  const remove = useMutation({
    mutationFn: () => diariesApi.deleteMessage(diaryId, message.id),
    onSuccess: () => {
      updateFeed(queryClient, diaryId, (messages) => messages.filter((item) => item.id !== message.id));
      void queryClient.invalidateQueries({ queryKey: diaryKeys.lists });
      onClose();
      showToast('Mensagem apagada.');
    },
    onError: (error) => {
      // Gone already: the feed drops it too.
      if (isDiaryRefusal(error, 'notFound')) {
        updateFeed(queryClient, diaryId, (messages) => messages.filter((item) => item.id !== message.id));
      }
    },
  });

  return (
    <ConfirmDialog
      title="Apagar esta mensagem?"
      message="A mensagem some de vez do diário. Não dá para desfazer."
      confirmLabel="Apagar"
      pendingLabel="Apagando…"
      tone="danger"
      pending={remove.isPending}
      error={remove.isError ? diaryFailureMessage(remove.error, 'message') : undefined}
      errorMessages={diaryFailureMessages}
      onConfirm={() => {
        remove.mutate();
      }}
      onCancel={onClose}
      returnFocusRef={returnFocusRef}
    />
  );
}

/** «Denunciar esta mensagem?»: a report has no reason; «Denúncia enviada» once sent. */
export function ReportMessageDialog({ diaryId, message, onClose }: MessageDialogProps) {
  const showToast = useToast();

  const report = useMutation({
    mutationFn: () => diariesApi.report(diaryId, message.id),
    onSuccess: () => {
      onClose();
      showToast('Denúncia enviada');
    },
  });

  return (
    <ConfirmDialog
      title="Denunciar esta mensagem?"
      message={`A mensagem de @${message.author.nickname} vai para a análise da administração.`}
      confirmLabel="Denunciar"
      pendingLabel="Enviando…"
      pending={report.isPending}
      error={report.isError ? diaryFailureMessage(report.error, 'message') : undefined}
      errorMessages={diaryFailureMessages}
      onConfirm={() => {
        report.mutate();
      }}
      onCancel={onClose}
    />
  );
}
