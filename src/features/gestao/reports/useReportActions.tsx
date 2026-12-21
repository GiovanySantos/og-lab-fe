import { useMutation } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';

import { failedTitle, showErrorToast } from '../../../components/errorToast';
import { Button } from '../../../components/Button';
import { DeleteReportedMessageDialog, PausePartnerDialog, SuspendDialog } from './ReportDialogs';
import { ignoredMessage, reportRemoval } from './reportFormat';
import { reportsApi } from './reportsApi';
import { type ReportEntry, isReportRefusal, reportFailureMessage, reportId } from './reportsContract';

/**
 * A report's actions, «Ignorar», «Excluir mensagem» (or «Remover …» for a discussion's) and «Suspender @apelido» (an admin author
 * gets a note in place of the last), and the dialogs the last two open: the screen places the
 * buttons and renders the dialogs beside, never inside, another dialog. A reported partner space
 * has «Ignorar» and «Pausar espaço» (a note in its place when the space is already paused). A
 * refusal of «Ignorar» is the error toast.
 */
export function useReportActions(
  entry: ReportEntry,
  onResolved: (messageId: string, message: string) => void,
  onGone: () => void,
): { readonly actions: ReactNode; readonly dialogs: ReactNode } {
  const [dialog, setDialog] = useState<'delete' | 'suspend' | 'pause' | null>(null);
  const id = reportId(entry);
  const done = (message: string) => {
    setDialog(null);
    onResolved(id, message);
  };

  const ignore = useMutation({
    mutationFn: () => reportsApi.ignore(id),
    onSuccess: () => {
      done(ignoredMessage(entry));
    },
    onError: (error) => {
      showErrorToast({ title: failedTitle, detail: reportFailureMessage(error) });
      if (isReportRefusal(error, 'notFound')) {
        onGone();
      }
    },
  });

  const ignoreButton = (
    <Button
      variant="secondary"
      onClick={() => {
        if (!ignore.isPending) {
          ignore.mutate();
        }
      }}
    >
      {ignore.isPending ? 'Ignorando…' : 'Ignorar'}
    </Button>
  );
  const close = () => {
    setDialog(null);
  };

  if (entry.source === 'partner') {
    return {
      actions: (
        <>
          {ignoreButton}
          {entry.partner.paused ? (
            <p className="text-sm text-green-gray">O espaço já está pausado: «Ignorar» fecha as denúncias.</p>
          ) : (
            <Button
              variant="danger"
              onClick={() => {
                setDialog('pause');
              }}
            >
              Pausar espaço
            </Button>
          )}
        </>
      ),
      dialogs: dialog === 'pause' ? <PausePartnerDialog entry={entry} onCancel={close} onDone={done} onGone={onGone} /> : null,
    };
  }

  const actions = (
    <>
      {ignoreButton}
      <Button
        variant="danger"
        onClick={() => {
          setDialog('delete');
        }}
      >
        {reportRemoval(entry).action}
      </Button>
      {entry.author.isAdmin ? (
        <p className="text-sm text-green-gray">@{entry.author.nickname} tem o cargo admin: a suspensão não se aplica.</p>
      ) : (
        <Button
          variant="secondary"
          onClick={() => {
            setDialog('suspend');
          }}
        >
          Suspender @{entry.author.nickname}
        </Button>
      )}
    </>
  );
  const dialogs =
    dialog === 'delete' ? (
      <DeleteReportedMessageDialog entry={entry} onCancel={close} onDone={done} onGone={onGone} />
    ) : dialog === 'suspend' ? (
      <SuspendDialog entry={entry} onCancel={close} onDone={done} onGone={onGone} />
    ) : null;

  return { actions, dialogs };
}
