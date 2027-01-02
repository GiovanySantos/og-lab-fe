import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type RefObject, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { ConfirmDialog } from '../../components/ConfirmDialog';
import { FormDialog } from '../../components/FormDialog';
import { TextAreaField } from '../../components/TextAreaField';
import { useToast } from '../../components/toastContext';
import { reportFirstInvalid, useFieldAlert } from '../../components/useFieldAlert';
import { discussionKeys, discussionsApi, updateFeed } from './api/discussionsApi';
import { ReasonDialog } from './DiscussionModeration';
import {
  type DiscussionMessage,
  cleanText,
  discussionFailureMessage,
  discussionFailureTexts,
  isDiscussionRefusal,
  messageMax,
  messageTextError,
  messageTextMessages,
} from './api/discussionsContract';

const failureMessages: readonly string[] = Object.values(discussionFailureTexts);

interface MessageDialogProps {
  readonly discussionId: string;
  readonly message: DiscussionMessage;
  readonly onClose: () => void;
}

/** «Editar mensagem»: the author's text in a long field; a saved edit shows «(editada)». */
export function EditDiscussionMessageDialog({ discussionId, message, onClose }: MessageDialogProps) {
  const queryClient = useQueryClient();
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const fieldAlert = useFieldAlert();

  const save = useMutation({
    mutationFn: (text: string) => discussionsApi.edit(discussionId, message.id, text),
    onSuccess: (edited) => {
      updateFeed(queryClient, discussionId, (messages) => messages.map((item) => (item.id === edited.id ? edited : item)));
      onClose();
    },
  });

  return (
    <FormDialog
      title="Editar mensagem"
      submitLabel="Salvar"
      pendingLabel="Salvando…"
      pending={save.isPending}
      error={save.isError ? discussionFailureMessage(save.error) : undefined}
      errorMessages={failureMessages}
      fieldAlert={fieldAlert.text}
      initialFocusRef={fieldRef}
      onCancel={onClose}
      onSubmit={(form) => {
        const value = form.get('text');
        const text = typeof value === 'string' ? value : '';
        // Beside a photo the text may be left empty (readings chosen 15).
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
        defaultValue={message.text ?? ''}
        error={fieldError}
        errorMessages={messageTextMessages}
        sizeClassName="min-h-40"
      />
    </FormDialog>
  );
}

/** «Apagar esta mensagem?»: the author's own reply goes for good, as in Diários. */
export function DeleteDiscussionMessageDialog({
  discussionId,
  message,
  onClose,
  returnFocusRef,
}: MessageDialogProps & {
  readonly returnFocusRef?: RefObject<HTMLElement | null>;
}) {
  const queryClient = useQueryClient();
  const showToast = useToast();
  const drop = () => {
    updateFeed(queryClient, discussionId, (messages) => messages.filter((item) => item.id !== message.id));
    void queryClient.invalidateQueries({
      queryKey: discussionKeys.discussion(discussionId),
    });
  };

  const remove = useMutation({
    mutationFn: () => discussionsApi.deleteMessage(discussionId, message.id),
    onSuccess: () => {
      drop();
      onClose();
      showToast('Mensagem apagada.');
    },
    onError: (error) => {
      if (isDiscussionRefusal(error, 'notFound')) {
        drop();
      }
    },
  });

  return (
    <ConfirmDialog
      title="Apagar esta mensagem?"
      message="A mensagem some de vez da discussão. Não dá para desfazer."
      confirmLabel="Apagar"
      pendingLabel="Apagando…"
      tone="danger"
      pending={remove.isPending}
      error={remove.isError ? discussionFailureMessage(remove.error) : undefined}
      errorMessages={failureMessages}
      onConfirm={() => {
        remove.mutate();
      }}
      onCancel={onClose}
      returnFocusRef={returnFocusRef}
    />
  );
}

/** «Denunciar esta mensagem?»: a report has no reason; «Denúncia enviada» once sent. */
export function ReportDiscussionMessageDialog({ discussionId, message, onClose }: MessageDialogProps) {
  const showToast = useToast();

  const report = useMutation({
    mutationFn: () => discussionsApi.report(discussionId, message.id),
    onSuccess: () => {
      onClose();
      showToast('Denúncia enviada');
    },
  });

  return (
    <ConfirmDialog
      title="Denunciar esta mensagem?"
      message={`A mensagem de @${message.author.nickname} vai para a análise da moderação.`}
      confirmLabel="Denunciar"
      pendingLabel="Enviando…"
      pending={report.isPending}
      error={report.isError ? discussionFailureMessage(report.error) : undefined}
      errorMessages={failureMessages}
      onConfirm={() => {
        report.mutate();
      }}
      onCancel={onClose}
    />
  );
}

/**
 * «Remover mensagem?»: the moderation's removal, with its «Motivo». The message stays in the
 * feed as «Mensagem removida pela moderação.» (contract, readings chosen 9).
 */
export function RemoveDiscussionMessageDialog({
  discussionId,
  message,
  onClose,
  returnFocusRef,
}: MessageDialogProps & {
  readonly returnFocusRef?: RefObject<HTMLElement | null>;
}) {
  const queryClient = useQueryClient();
  const showToast = useToast();

  return (
    <ReasonDialog
      title="Remover mensagem?"
      message={`A mensagem de @${message.author.nickname} passa a aparecer como «Mensagem removida pela moderação.» para todos. O motivo fica registrado.`}
      submitLabel="Remover mensagem"
      remove={(reason) => discussionsApi.removeMessage(discussionId, message.id, reason)}
      onRemoved={() => {
        updateFeed(queryClient, discussionId, (messages) =>
          messages.map((item) =>
            item.id === message.id
              ? {
                  ...item,
                  text: null,
                  removed: true,
                  canEdit: false,
                  canDelete: false,
                  canReport: false,
                  canRemove: false,
                }
              : item,
          ),
        );
        void queryClient.invalidateQueries({
          queryKey: discussionKeys.discussion(discussionId),
        });
        onClose();
        showToast('Mensagem removida.');
      }}
      onFailed={(error) => {
        if (isDiscussionRefusal(error, 'notFound')) {
          void queryClient.invalidateQueries({
            queryKey: discussionKeys.messages(discussionId),
          });
        }
      }}
      onCancel={onClose}
      returnFocusRef={returnFocusRef}
    />
  );
}
