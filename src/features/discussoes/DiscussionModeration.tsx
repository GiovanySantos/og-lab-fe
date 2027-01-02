import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type RefObject, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { failedTitle, showErrorToast } from '../../components/errorToast';
import { Button } from '../../components/Button';
import { FormDialog } from '../../components/FormDialog';
import { TextAreaField } from '../../components/TextAreaField';
import { Tile } from '../../components/Tile';
import { useToast } from '../../components/toastContext';
import { reportFirstInvalid, useFieldAlert } from '../../components/useFieldAlert';
import { DiaryIcon } from '../diarios/diaryIcons';
import { reasonError, reasonMax, reasonMessages } from '../gestao/reports/reportsContract';
import {
  type DiscussionModeration,
  discussionKeys,
  discussionsApi,
  dropDiscussion,
  storeDiscussion,
  useForums,
} from './api/discussionsApi';
import {
  type Discussion,
  discussionFailureMessage,
  discussionFailureTexts,
  isDiscussionRefusal,
} from './api/discussionsContract';

const failureMessages: readonly string[] = Object.values(discussionFailureTexts);

/** The toast after a save of `PUT .../moderation`, by what it changed. */
function moderatedMessage(change: Partial<DiscussionModeration>, updated: Discussion): string {
  if (change.forumId !== undefined) {
    return `Discussão movida para «${updated.forum.name}».`;
  }
  if (change.locked !== undefined) {
    return change.locked ? 'Discussão trancada.' : 'Discussão destrancada.';
  }
  return change.featured === true ? 'Discussão destacada no fórum.' : 'Destaque removido.';
}

type Dialog = 'move' | 'remove' | null;

/**
 * «Moderação» (canvas `DiscussoesBDiscussao`), under «Sobre» for a holder of `moderate` only:
 * «Destacar no fórum», «Trancar discussão», «Mover para outro fórum» and «Remover discussão»
 * (contract, readings chosen 9 and 10). A save sends the `updatedAt` it read; when the
 * discussion changed meanwhile it reads it again and says so.
 */
export function ModerationTile({ discussion, onRemoved }: { readonly discussion: Discussion; readonly onRemoved: () => void }) {
  const queryClient = useQueryClient();
  const showToast = useToast();
  const headingId = useId();
  const [dialog, setDialog] = useState<Dialog>(null);
  const forums = useForums();
  const others = (forums.data ?? []).filter((forum) => forum.id !== discussion.forum.id);

  const moderate = useMutation({
    mutationFn: (change: Partial<DiscussionModeration>) => discussionsApi.moderate(discussion, change),
    onSuccess: (updated, change) => {
      storeDiscussion(queryClient, updated);
      void queryClient.invalidateQueries({ queryKey: discussionKeys.lists });
      void queryClient.invalidateQueries({ queryKey: discussionKeys.forums });
      setDialog(null);
      showToast(moderatedMessage(change, updated));
    },
    onError: (error) => {
      if (isDiscussionRefusal(error, 'stale') || isDiscussionRefusal(error, 'notFound')) {
        void queryClient.invalidateQueries({
          queryKey: discussionKeys.discussion(discussion.id),
        });
      }
      showErrorToast({ title: failedTitle, detail: discussionFailureMessage(error) });
    },
  });

  const save = (change: Partial<DiscussionModeration>) => {
    if (!moderate.isPending) {
      moderate.mutate(change);
    }
  };

  return (
    <Tile tone="dark" labelledBy={headingId} className="flex-none gap-1.5">
      <h2 id={headingId} className="text-card-title font-bold">
        Moderação
      </h2>
      <p className="text-sm text-green-gray">Só quem modera vê este bloco.</p>
      <div className="mt-1 flex flex-wrap gap-2">
        <Button
          variant="secondary"
          className="gap-2"
          onClick={() => {
            save({ featured: !discussion.featured });
          }}
        >
          <DiaryIcon name="star" />
          {discussion.featured ? 'Remover destaque' : 'Destacar no fórum'}
        </Button>
        <Button
          variant="secondary"
          className="gap-2"
          onClick={() => {
            save({ locked: !discussion.locked });
          }}
        >
          <DiaryIcon name="lock" />
          {discussion.locked ? 'Destrancar discussão' : 'Trancar discussão'}
        </Button>
        {others.length > 0 && (
          <Button
            variant="secondary"
            className="gap-2"
            onClick={() => {
              moderate.reset();
              setDialog('move');
            }}
          >
            <DiaryIcon name="move" />
            Mover para outro fórum
          </Button>
        )}
        <Button
          variant="danger"
          className="gap-2"
          onClick={() => {
            setDialog('remove');
          }}
        >
          <DiaryIcon name="ban" />
          Remover discussão
        </Button>
      </div>
      {dialog === 'move' && (
        <MoveDiscussionDialog
          discussion={discussion}
          forums={others}
          pending={moderate.isPending}
          error={moderate.isError ? discussionFailureMessage(moderate.error) : undefined}
          onMove={(forumId) => {
            save({ forumId });
          }}
          onCancel={() => {
            setDialog(null);
          }}
        />
      )}
      {dialog === 'remove' && (
        <ReasonDialog
          title="Remover discussão?"
          message={`A discussão «${discussion.title}» e as respostas saem de «${discussion.forum.name}» para todos. O motivo fica registrado, e a remoção não pode ser desfeita pelo app.`}
          submitLabel="Remover discussão"
          remove={(reason) => discussionsApi.removeByModeration(discussion.id, reason)}
          onRemoved={() => {
            dropDiscussion(queryClient, discussion.id);
            void queryClient.invalidateQueries({
              queryKey: discussionKeys.pinned,
            });
            onRemoved();
            showToast('Discussão removida.');
          }}
          onCancel={() => {
            setDialog(null);
          }}
        />
      )}
    </Tile>
  );
}

/** «Mover para outro fórum»: the forums the moderator sees, the topics cleared on the way. */
function MoveDiscussionDialog({
  discussion,
  forums,
  pending,
  error,
  onMove,
  onCancel,
}: {
  readonly discussion: Discussion;
  readonly forums: readonly { readonly id: string; readonly name: string }[];
  readonly pending: boolean;
  readonly error: string | undefined;
  readonly onMove: (forumId: string) => void;
  readonly onCancel: () => void;
}) {
  const noteId = useId();
  const firstRef = useRef<HTMLInputElement>(null);

  return (
    <FormDialog
      title="Mover para outro fórum"
      describedBy={noteId}
      submitLabel="Mover"
      pendingLabel="Movendo…"
      pending={pending}
      error={error}
      errorMessages={failureMessages}
      initialFocusRef={firstRef}
      onCancel={onCancel}
      onSubmit={(form) => {
        const value = form.get('forum');
        const forum = forums.find((item) => item.id === value) ?? forums[0];

        if (forum !== undefined) {
          onMove(forum.id);
        }
      }}
    >
      <p id={noteId} className="text-sm text-green-gray">
        «{discussion.title}» sai de «{discussion.forum.name}» com todas as mensagens. Os temas saem, porque cada fórum tem os
        seus.
      </p>
      <fieldset className="flex min-w-0 flex-col">
        <legend className="mb-1 font-semibold">Fórum</legend>
        {forums.map((forum, index) => (
          <label key={forum.id} className="flex min-h-11 cursor-pointer items-center gap-3">
            <input
              ref={index === 0 ? firstRef : undefined}
              type="radio"
              name="forum"
              value={forum.id}
              defaultChecked={index === 0}
              className="size-5 shrink-0 cursor-pointer accent-success-green"
            />
            <span className="py-2">{forum.name}</span>
          </label>
        ))}
      </fieldset>
    </FormDialog>
  );
}

/**
 * A removal by the moderation, which asks for its «Motivo» (contract, readings chosen 9): 1 to
 * 500 characters, recorded with who removed it.
 */
export function ReasonDialog({
  title,
  message,
  submitLabel,
  remove,
  onRemoved,
  onCancel,
  onFailed,
  returnFocusRef,
  failureMessage = discussionFailureMessage,
  errorMessages = failureMessages,
}: {
  readonly title: string;
  readonly message: string;
  readonly submitLabel: string;
  readonly remove: (reason: string) => Promise<null>;
  readonly onRemoved: () => void;
  readonly onCancel: () => void;
  readonly onFailed?: ((error: Error) => void) | undefined;
  readonly returnFocusRef?: RefObject<HTMLElement | null> | undefined;
  /** The pt-BR text of a failed removal, and every text it can be: Discussões' by default, Comunidade's there. */
  readonly failureMessage?: (error: unknown) => string;
  readonly errorMessages?: readonly string[];
}) {
  const noteId = useId();
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const fieldAlert = useFieldAlert();

  const removal = useMutation({
    mutationFn: remove,
    onSuccess: onRemoved,
    onError: (error) => {
      onFailed?.(error);
    },
  });

  return (
    <FormDialog
      title={title}
      describedBy={noteId}
      submitLabel={submitLabel}
      pendingLabel="Removendo…"
      pending={removal.isPending}
      error={removal.isError ? failureMessage(removal.error) : undefined}
      errorMessages={errorMessages}
      fieldAlert={fieldAlert.text}
      initialFocusRef={reasonRef}
      returnFocusRef={returnFocusRef}
      onCancel={onCancel}
      onSubmit={(form) => {
        const value = form.get('reason');
        const reason = typeof value === 'string' ? value : '';
        const refused = reasonError(reason);

        removal.reset();
        flushSync(() => {
          setFieldError(refused);
          fieldAlert.clear();
        });
        if (!reportFirstInvalid([{ input: reasonRef.current, error: refused }], fieldAlert.announceLater)) {
          removal.mutate(reason.normalize('NFC').trim());
        }
      }}
    >
      <p id={noteId} className="text-sm text-green-gray">
        {message}
      </p>
      <TextAreaField need="required"
        ref={reasonRef}
        label="Motivo"
        name="reason"
        maxLength={reasonMax}
        error={fieldError}
        errorMessages={reasonMessages}
        sizeClassName="min-h-24"
      />
    </FormDialog>
  );
}
