import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type RefObject, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { ConfirmDialog } from '../../components/ConfirmDialog';
import { FormDialog } from '../../components/FormDialog';
import { TextAreaField } from '../../components/TextAreaField';
import { useToast } from '../../components/toastContext';
import { reportFirstInvalid, useFieldAlert } from '../../components/useFieldAlert';
import { cleanText, messageMax, messageTextError, messageTextMessages } from '../diarios/api/diariesContract';
import { ReasonDialog } from '../discussoes/DiscussionModeration';
import { communityApi, communityKeys, refreshTabs, updateFeed } from './api/communityApi';
import { type CommunityMessage, communityFailureMessage, communityFailureTexts, isCommunityRefusal } from './api/communityContract';

const failureMessages: readonly string[] = Object.values(communityFailureTexts);

interface MessageDialogProps {
  readonly tabId: string;
  readonly message: CommunityMessage;
  readonly onClose: () => void;
}

/** «Editar mensagem»: the author's text in a long field; a saved edit shows «(editada)». */
export function EditCommunityMessageDialog({ tabId, message, onClose }: MessageDialogProps) {
  const queryClient = useQueryClient();
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const fieldAlert = useFieldAlert();

  const save = useMutation({
    mutationFn: (text: string) => communityApi.edit(tabId, message.id, text),
    onSuccess: (edited) => {
      updateFeed(queryClient, tabId, (messages) => messages.map((item) => (item.id === edited.id ? edited : item)));
      refreshTabs(queryClient, tabId);
      onClose();
    },
  });

  return (
    <FormDialog
      title="Editar mensagem"
      submitLabel="Salvar"
      pendingLabel="Salvando…"
      pending={save.isPending}
      error={save.isError ? communityFailureMessage(save.error) : undefined}
      errorMessages={failureMessages}
      fieldAlert={fieldAlert.text}
      initialFocusRef={fieldRef}
      onCancel={onClose}
      onSubmit={(form) => {
        const value = form.get('text');
        const text = typeof value === 'string' ? value : '';
        // Beside a photo the text may be left empty (contract, readings chosen 8).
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

/** «Apagar esta mensagem?»: the author's own message goes for good, with no placeholder (readings chosen 6). */
export function DeleteCommunityMessageDialog({
  tabId,
  message,
  onClose,
  returnFocusRef,
}: MessageDialogProps & { readonly returnFocusRef?: RefObject<HTMLElement | null> }) {
  const queryClient = useQueryClient();
  const showToast = useToast();
  const drop = () => {
    updateFeed(queryClient, tabId, (messages) => messages.filter((item) => item.id !== message.id));
    refreshTabs(queryClient, tabId);
  };

  const remove = useMutation({
    mutationFn: () => communityApi.deleteMessage(tabId, message.id),
    onSuccess: () => {
      drop();
      onClose();
      showToast('Mensagem apagada.');
    },
    onError: (error) => {
      if (isCommunityRefusal(error, 'notFound')) {
        drop();
      }
    },
  });

  return (
    <ConfirmDialog
      title="Apagar esta mensagem?"
      message="A mensagem some de vez da aba. Não dá para desfazer."
      confirmLabel="Apagar"
      pendingLabel="Apagando…"
      tone="danger"
      pending={remove.isPending}
      error={remove.isError ? communityFailureMessage(remove.error) : undefined}
      errorMessages={failureMessages}
      onConfirm={() => {
        remove.mutate();
      }}
      onCancel={onClose}
      returnFocusRef={returnFocusRef}
    />
  );
}

/** «Denunciar esta mensagem?»: a report has no reason; «Denúncia enviada» once sent (readings chosen 7). */
export function ReportCommunityMessageDialog({ tabId, message, onClose }: MessageDialogProps) {
  const showToast = useToast();

  const report = useMutation({
    mutationFn: () => communityApi.report(tabId, message.id),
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
      error={report.isError ? communityFailureMessage(report.error) : undefined}
      errorMessages={failureMessages}
      onConfirm={() => {
        report.mutate();
      }}
      onCancel={onClose}
    />
  );
}

/**
 * «Remover mensagem?»: the moderation's removal, with its «Motivo» (1 to 500 characters). The
 * message stays in the feed as «Mensagem removida pela moderação.», its photo deleted (readings
 * chosen 6 and 8).
 */
export function RemoveCommunityMessageDialog({
  tabId,
  message,
  onClose,
  returnFocusRef,
}: MessageDialogProps & { readonly returnFocusRef?: RefObject<HTMLElement | null> }) {
  const queryClient = useQueryClient();
  const showToast = useToast();

  return (
    <ReasonDialog
      title="Remover mensagem?"
      message={`A mensagem de @${message.author.nickname} passa a aparecer como «Mensagem removida pela moderação.» para todos. O motivo fica registrado.`}
      submitLabel="Remover mensagem"
      remove={(reason) => communityApi.removeMessage(tabId, message.id, reason)}
      failureMessage={communityFailureMessage}
      errorMessages={failureMessages}
      onRemoved={() => {
        updateFeed(queryClient, tabId, (messages) =>
          messages.map((item) =>
            item.id === message.id
              ? { ...item, text: null, image: null, removed: true, canEdit: false, canDelete: false, canReport: false, canRemove: false }
              : item,
          ),
        );
        refreshTabs(queryClient, tabId);
        onClose();
        showToast('Mensagem removida.');
      }}
      onFailed={(error) => {
        if (isCommunityRefusal(error, 'notFound')) {
          void queryClient.invalidateQueries({ queryKey: communityKeys.messages(tabId) });
          refreshTabs(queryClient, tabId);
        }
      }}
      onCancel={onClose}
      returnFocusRef={returnFocusRef}
    />
  );
}
