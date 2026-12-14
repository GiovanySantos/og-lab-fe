import { useMutation } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';

import { Button } from '../../../components/Button';
import { useToast } from '../../../components/toastContext';
import { DeleteReportedMessageDialog, SuspendDialog } from './ReportDialogs';
import { reportRemoval } from './reportFormat';
import { reportsApi } from './reportsApi';
import { type ReportEntry, isReportRefusal, reportFailureMessage } from './reportsContract';

/**
 * A report's actions, «Ignorar», «Excluir mensagem» (or «Remover …» for a discussion's) and «Suspender @apelido» (an admin author
 * gets a note in place of the last), and the dialogs the last two open: the screen places the
 * buttons and renders the dialogs beside, never inside, another dialog. A refusal of «Ignorar»
 * is a toast.
 */
export function useReportActions(
  entry: ReportEntry,
  onResolved: (messageId: string, message: string) => void,
  onGone: () => void,
): { readonly actions: ReactNode; readonly dialogs: ReactNode } {
  const showToast = useToast();
  const [dialog, setDialog] = useState<'delete' | 'suspend' | null>(null);
  const done = (message: string) => {
    setDialog(null);
    onResolved(entry.messageId, message);
  };

  const ignore = useMutation({
    mutationFn: () => reportsApi.ignore(entry.messageId),
    onSuccess: () => {
      done(`Denúncias ignoradas. A mensagem continua ${entry.source === 'diary' ? 'no diário' : 'na discussão'}.`);
    },
    onError: (error) => {
      showToast(reportFailureMessage(error));
      if (isReportRefusal(error, 'notFound')) {
        onGone();
      }
    },
  });

  const actions = (
    <>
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
  const close = () => {
    setDialog(null);
  };
  const dialogs =
    dialog === 'delete' ? (
      <DeleteReportedMessageDialog entry={entry} onCancel={close} onDone={done} onGone={onGone} />
    ) : dialog === 'suspend' ? (
      <SuspendDialog entry={entry} onCancel={close} onDone={done} onGone={onGone} />
    ) : null;

  return { actions, dialogs };
}
