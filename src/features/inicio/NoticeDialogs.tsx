import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type RefObject, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { Button } from '../../components/Button';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Dialog } from '../../components/Dialog';
import { FormDialog } from '../../components/FormDialog';
import { LinkifiedText } from '../../components/LinkifiedText';
import { TextAreaField } from '../../components/TextAreaField';
import { TextField } from '../../components/TextField';
import { reportFirstInvalid, useFieldAlert } from '../../components/useFieldAlert';
import { type NoticeDraft, formatNoticeDate, homeApi, homeKeys } from './api/homeApi';
import {
  type Notice,
  cleanText,
  homeFailureMessage,
  homeFailureMessages,
  longTextMessages,
  noticeGoneMessage,
  noticeTextError,
  noticeTextMax,
  noticeTitleError,
  noticeTitleMax,
  noticeTitleMessages,
  textLength,
} from './api/homeContract';

interface NoticeDialogProps {
  /** The notice, or `undefined` once it expired or was deleted while the dialog was open. */
  readonly notice: Notice | undefined;
  readonly isAdmin: boolean;
  readonly onEdit: () => void;
  readonly onDelete: () => void;
  readonly onClose: () => void;
  readonly returnFocusRef?: RefObject<HTMLElement | null> | undefined;
}

/** A whole notice: its title, date and full text with its links clickable; «Editar» and «Excluir» for admins. */
export function NoticeDialog({ notice, isAdmin, onEdit, onDelete, onClose, returnFocusRef }: NoticeDialogProps) {
  const dateId = useId();
  const textId = useId();

  if (notice === undefined) {
    return (
      <Dialog
        title="Aviso"
        describedBy={textId}
        onDismiss={onClose}
        returnFocusRef={returnFocusRef}
        footer={
          <Button variant="secondary" onClick={onClose}>
            Fechar
          </Button>
        }
      >
        <p id={textId} className="mt-4">
          {noticeGoneMessage}
        </p>
      </Dialog>
    );
  }

  return (
    <Dialog
      title={notice.title}
      describedBy={`${dateId} ${textId}`}
      onDismiss={onClose}
      returnFocusRef={returnFocusRef}
      footer={
        <>
          {isAdmin && (
            <>
              <Button variant="secondary" onClick={onEdit}>
                Editar
              </Button>
              <Button variant="danger" onClick={onDelete}>
                Excluir
              </Button>
            </>
          )}
          <Button variant="secondary" onClick={onClose}>
            Fechar
          </Button>
        </>
      }
    >
      <p id={dateId} className="mt-1 text-sm text-green-gray">
        Publicado em {formatNoticeDate(notice.publishedAt)}
      </p>
      <div id={textId} className="mt-4">
        <LinkifiedText text={notice.text} />
      </div>
    </Dialog>
  );
}

interface AllNoticesDialogProps {
  readonly notices: readonly Notice[];
  readonly onOpen: (id: string) => void;
  readonly onClose: () => void;
  /** The count line, a focus target when an open notice goes away. */
  readonly countRef: RefObject<HTMLParagraphElement | null>;
}

/** «Ver todos»: every valid notice, newest first, each opening the same way as on the tile. */
export function AllNoticesDialog({ notices, onOpen, onClose, countRef }: AllNoticesDialogProps) {
  const countId = useId();

  return (
    <Dialog
      title="Mural de avisos"
      describedBy={countId}
      onDismiss={onClose}
      footer={
        <Button variant="secondary" onClick={onClose}>
          Fechar
        </Button>
      }
    >
      <p id={countId} ref={countRef} tabIndex={-1} className="mt-1 text-sm text-green-gray">
        {notices.length === 0 ? 'Nenhum aviso por enquanto.' : notices.length === 1 ? '1 aviso.' : `${String(notices.length)} avisos.`}
      </p>
      {notices.length > 0 && (
        <ul className="mt-4 flex flex-col gap-2">
          {notices.map((notice) => (
            <li key={notice.id}>
              <NoticeSummaryButton notice={notice} onOpen={onOpen} />
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}

/**
 * A notice on the tile or in «Ver todos»: a button named by the title and described by the date
 * and a two-line summary, where links stay plain text. It is at least as tall as a one-line title
 * over a two-line summary (92 px, the board's placeholder row), so a short notice keeps the room.
 */
export function NoticeSummaryButton({ notice, onOpen }: { readonly notice: Notice; readonly onOpen: (id: string) => void }) {
  const titleId = useId();
  const dateId = useId();
  const summaryId = useId();

  return (
    <button
      type="button"
      aria-labelledby={titleId}
      aria-describedby={`${dateId} ${summaryId}`}
      onClick={() => {
        onOpen(notice.id);
      }}
      className="flex min-h-23 w-full cursor-pointer flex-col gap-1 rounded-[1.375rem] border border-transparent bg-plant-black/45 px-4 py-3 text-left hover:bg-plant-black/70"
    >
      <span className="flex flex-wrap items-baseline justify-between gap-x-2">
        <span id={titleId} className="min-w-0 font-semibold wrap-break-word">
          {notice.title}
        </span>
        <span id={dateId} className="text-xs whitespace-nowrap text-green-gray">
          {formatNoticeDate(notice.publishedAt)}
        </span>
      </span>
      <span id={summaryId} className="line-clamp-2 text-sm wrap-break-word">
        {notice.text}
      </span>
    </button>
  );
}

interface FieldErrors {
  readonly title: string | undefined;
  readonly text: string | undefined;
}

const noErrors: FieldErrors = { title: undefined, text: undefined };

interface NoticeFormDialogProps {
  /** The notice being edited; a new notice without it. */
  readonly notice?: Notice | undefined;
  readonly onSaved: (notice: Notice, created: boolean) => void;
  readonly onCancel: () => void;
}

/** «Novo aviso» and «Editar aviso»: «Título» and «Texto», each with its limit counted as the admin types. */
export function NoticeFormDialog({ notice, onSaved, onCancel }: NoticeFormDialogProps) {
  const queryClient = useQueryClient();
  const titleRef = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [errors, setErrors] = useState<FieldErrors>(noErrors);
  const [titleCount, setTitleCount] = useState(() => textLength(notice?.title ?? ''));
  const fieldAlert = useFieldAlert();
  const mutation = useMutation({
    mutationFn: (draft: NoticeDraft) =>
      notice === undefined ? homeApi.createNotice(draft) : homeApi.updateNotice(notice.id, draft),
    onSuccess: (saved) => {
      queryClient.setQueryData<readonly Notice[]>(homeKeys.notices, (current) =>
        current === undefined ? current : [saved, ...current.filter((item) => item.id !== saved.id)],
      );
      onSaved(saved, notice === undefined);
    },
    // A refusal included: a notice gone meanwhile leaves the board when it is read again.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: homeKeys.notices });
    },
    gcTime: 0,
  });

  const handleSubmit = (form: FormData) => {
    const title = readText(form, 'title');
    const text = readText(form, 'text');
    const next: FieldErrors = { title: noticeTitleError(title), text: noticeTextError(text) };

    mutation.reset();
    flushSync(() => {
      setErrors(next);
      fieldAlert.clear();
    });

    const failed = reportFirstInvalid(
      [
        { input: titleRef.current, error: next.title },
        { input: textRef.current, error: next.text },
      ],
      fieldAlert.announceLater,
    );

    if (!failed) {
      mutation.mutate({ title: cleanText(title), text: cleanText(text) });
    }
  };

  return (
    <FormDialog
      title={notice === undefined ? 'Novo aviso' : 'Editar aviso'}
      submitLabel={notice === undefined ? 'Publicar' : 'Salvar'}
      pendingLabel={notice === undefined ? 'Publicando…' : 'Salvando…'}
      pending={mutation.isPending}
      error={mutation.isError ? homeFailureMessage(mutation.error) : undefined}
      errorMessages={homeFailureMessages}
      fieldAlert={fieldAlert.text}
      onSubmit={handleSubmit}
      onCancel={onCancel}
      initialFocusRef={titleRef}
    >
      <TextField need="required"
        ref={titleRef}
        label="Título"
        name="title"
        defaultValue={notice?.title ?? ''}
        autoComplete="off"
        hint={`${String(titleCount)} de ${String(noticeTitleMax)} caracteres${titleCount > noticeTitleMax ? ', acima do limite' : ''}`}
        error={errors.title}
        errorMessages={noticeTitleMessages}
        onChange={(event) => {
          setTitleCount(textLength(event.currentTarget.value));
        }}
      />
      <TextAreaField need="required"
        ref={textRef}
        label="Texto"
        name="text"
        maxLength={noticeTextMax}
        defaultValue={notice?.text ?? ''}
        error={errors.text}
        errorMessages={longTextMessages(noticeTextMax)}
      />
      <p className="text-sm text-green-gray">
        Links que começam com http:// ou https:// viram links. O aviso some do mural 24 horas depois de publicado.
      </p>
    </FormDialog>
  );
}

interface DeleteNoticeDialogProps {
  readonly notice: Notice;
  readonly onDeleted: () => void;
  readonly onCancel: () => void;
  readonly returnFocusRef?: RefObject<HTMLElement | null> | undefined;
}

/** «Excluir este aviso?», in red: the notice leaves the board for everyone. */
export function DeleteNoticeDialog({ notice, onDeleted, onCancel, returnFocusRef }: DeleteNoticeDialogProps) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => homeApi.deleteNotice(notice.id),
    onSuccess: () => {
      queryClient.setQueryData<readonly Notice[]>(homeKeys.notices, (current) =>
        current?.filter((item) => item.id !== notice.id),
      );
      onDeleted();
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: homeKeys.notices });
    },
    gcTime: 0,
  });

  return (
    <ConfirmDialog
      title="Excluir este aviso?"
      message={`«${notice.title}» sai do mural para todos agora.`}
      confirmLabel="Excluir"
      pendingLabel="Excluindo…"
      tone="danger"
      pending={mutation.isPending}
      error={mutation.isError ? homeFailureMessage(mutation.error) : undefined}
      errorMessages={homeFailureMessages}
      onConfirm={() => {
        mutation.mutate();
      }}
      onCancel={onCancel}
      returnFocusRef={returnFocusRef}
    />
  );
}

function readText(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
}
