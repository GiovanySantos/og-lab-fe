import { Button } from '../../../components/Button';
import { Dialog } from '../../../components/Dialog';
import { ReportFacts } from './ReportDetail';
import { reportTitle } from './reportFormat';
import type { ReportEntry } from './reportsContract';
import { useReportActions } from './useReportActions';

interface ReportDialogProps {
  readonly entry: ReportEntry;
  /** After an action closed the message's reports, with the toast to show. */
  readonly onResolved: (messageId: string, message: string) => void;
  /** A refusal that means the report is gone: the queue reads again. */
  readonly onGone: () => void;
  readonly onClose: () => void;
}

/**
 * «Mensagem denunciada» (M8), opened from a report on the panel's «Denúncias» tile: what the
 * «Denúncias» screen shows beside its list, the bubble and its facts, with the same three
 * actions in the footer; «Excluir mensagem» and «Suspender» (M9) confirm over it. A reported
 * partner space is «Parceiro denunciado», with «Ignorar» and «Pausar espaço».
 */
export function ReportDialog({ entry, onResolved, onGone, onClose }: ReportDialogProps) {
  const { actions, dialogs } = useReportActions(entry, onResolved, onGone);

  return (
    <>
      <Dialog
        title={reportTitle(entry)}
        size="md"
        onDismiss={onClose}
        footer={
          <>
            {actions}
            <Button variant="secondary" onClick={onClose}>
              Fechar
            </Button>
          </>
        }
      >
        <div className="mt-4 flex flex-col gap-4">
          <ReportFacts entry={entry} />
        </div>
      </Dialog>
      {dialogs}
    </>
  );
}
