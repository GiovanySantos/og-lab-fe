import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type RefObject, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { FormDialog } from '../../../components/FormDialog';
import { TextAreaField } from '../../../components/TextAreaField';
import { useToast } from '../../../components/toastContext';
import { reportFirstInvalid, useFieldAlert } from '../../../components/useFieldAlert';
import { cleanText, messageMax, messageTextError, messageTextMessages } from '../../diarios/api/diariesContract';
import { partnerKeys } from '../api/partnersApi';
import { roomApi, updateRoomFeed } from './roomApi';
import { type RoomMessage, isRoomRefusal, roomFailureMessage, roomFailureMessages } from './roomContract';

interface RoomMessageDialogProps {
  readonly roomId: string;
  readonly message: RoomMessage;
  readonly onClose: () => void;
}

/** «Editar mensagem»: the author's text in a long field; a saved edit shows «(editada)». */
export function EditRoomMessageDialog({ roomId, message, onClose }: RoomMessageDialogProps) {
  const queryClient = useQueryClient();
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const fieldAlert = useFieldAlert();

  const save = useMutation({
    mutationFn: (text: string) => roomApi.edit(roomId, message.id, text),
    onSuccess: (edited) => {
      updateRoomFeed(queryClient, roomId, (messages) => messages.map((item) => (item.id === edited.id ? edited : item)));
      void queryClient.invalidateQueries({ queryKey: partnerKeys.overview });
      onClose();
    },
  });

  return (
    <FormDialog
      title="Editar mensagem"
      submitLabel="Salvar"
      pendingLabel="Salvando…"
      pending={save.isPending}
      error={save.isError ? roomFailureMessage(save.error) : undefined}
      errorMessages={roomFailureMessages}
      fieldAlert={fieldAlert.text}
      initialFocusRef={fieldRef}
      onCancel={onClose}
      onSubmit={(form) => {
        const value = form.get('text');
        const text = typeof value === 'string' ? value : '';
        // Beside a photo the text may be left empty (contract, readings chosen 9).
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

/**
 * «Apagar esta mensagem?»: the author's own, or, for the creator, any message of their room. It
 * goes for good, with no placeholder in the feed.
 */
export function DeleteRoomMessageDialog({
  roomId,
  message,
  onClose,
  returnFocusRef,
}: RoomMessageDialogProps & { readonly returnFocusRef?: RefObject<HTMLElement | null> }) {
  const queryClient = useQueryClient();
  const showToast = useToast();
  const drop = () => {
    updateRoomFeed(queryClient, roomId, (messages) => messages.filter((item) => item.id !== message.id));
  };

  const remove = useMutation({
    mutationFn: () => roomApi.remove(roomId, message.id),
    onSuccess: () => {
      drop();
      void queryClient.invalidateQueries({ queryKey: partnerKeys.overview });
      onClose();
      showToast('Mensagem apagada.');
    },
    onError: (error) => {
      // Gone already: the feed drops it too.
      if (isRoomRefusal(error, 'notFound')) {
        drop();
      }
    },
  });

  return (
    <ConfirmDialog
      title="Apagar esta mensagem?"
      message="A mensagem some de vez da sala. Não dá para desfazer."
      confirmLabel="Apagar"
      pendingLabel="Apagando…"
      tone="danger"
      pending={remove.isPending}
      error={remove.isError ? roomFailureMessage(remove.error) : undefined}
      errorMessages={roomFailureMessages}
      onConfirm={() => {
        remove.mutate();
      }}
      onCancel={onClose}
      returnFocusRef={returnFocusRef}
    />
  );
}

/** «Denunciar esta mensagem?»: a report has no reason; «Denúncia enviada» once sent. */
export function ReportRoomMessageDialog({ roomId, message, onClose }: RoomMessageDialogProps) {
  const showToast = useToast();

  const report = useMutation({
    mutationFn: () => roomApi.report(roomId, message.id),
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
      error={report.isError ? roomFailureMessage(report.error) : undefined}
      errorMessages={roomFailureMessages}
      onConfirm={() => {
        report.mutate();
      }}
      onCancel={onClose}
    />
  );
}
