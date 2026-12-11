import { useMutation } from '@tanstack/react-query';
import { useId, useState } from 'react';

import { Button } from '../../../components/Button';
import { Tile } from '../../../components/Tile';
import { useToast } from '../../../components/toastContext';
import { BodyState, DiaryHeader, MessageBubble } from '../../diarios/diaryParts';
import { DiaryIcon } from '../../diarios/diaryIcons';
import { gestaoPaths } from '../gestaoPaths';
import { DeleteReportedMessageDialog, SuspendDialog } from './ReportDialogs';
import { formatReportInstant } from './reportFormat';
import { reportsApi } from './reportsApi';
import { type ReportEntry, isReportRefusal, reportFailureMessage } from './reportsContract';

interface ReportDetailProps {
  /** The message open; `undefined` from `md` while the queue has none to open. */
  readonly entry: ReportEntry | undefined;
  /** The queue is being read. */
  readonly loading: boolean;
  /** A message id the queue no longer holds: resolved elsewhere, or a wrong address. */
  readonly missing: boolean;
  /** Below `md` the detail is a screen of its own, with «Denúncias» to go back. */
  readonly standalone: boolean;
  /** After an action closed its reports: the queue drops it and shows the toast. */
  readonly onResolved: (messageId: string, message: string) => void;
  /** A refusal that means the report is gone: the queue reads again. */
  readonly onGone: () => void;
  readonly className?: string;
}

const backToList = { to: gestaoPaths.reports, label: 'Denúncias' } as const;

/**
 * The reported message (docs/specs/diaries.md, «Reports and moderation»): its bubble, the diary,
 * the author, when it was sent, the first report, the number of reports and who reported it,
 * and the actions «Ignorar», «Excluir mensagem» and «Suspender @apelido». An author who is an
 * admin cannot be suspended: a short note stands in place of that button.
 */
export function ReportDetail({ entry, loading, missing, standalone, onResolved, onGone, className = '' }: ReportDetailProps) {
  const titleId = useId();
  const back = standalone ? backToList : undefined;

  return (
    <Tile tone="dark" labelledBy={titleId} className={`overflow-hidden ${className}`}>
      {entry === undefined && loading ? (
        <>
          <DiaryHeader titleId={titleId} title="Mensagem denunciada" back={back} />
          <BodyState role="status" icon={<DiaryIcon name="flag" />} title="Carregando denúncia…" />
        </>
      ) : entry === undefined ? (
        <>
          <DiaryHeader titleId={titleId} title="Mensagem denunciada" back={back} />
          <BodyState
            role={missing ? 'alert' : undefined}
            icon={<DiaryIcon name={missing ? 'alert' : 'flag'} />}
            title={missing ? 'Esta denúncia já foi resolvida ou a mensagem foi apagada.' : 'Nada para revisar.'}
            hint={missing ? 'Escolha outra denúncia na lista.' : undefined}
          />
        </>
      ) : (
        <LoadedDetail key={entry.messageId} entry={entry} titleId={titleId} back={back} onResolved={onResolved} onGone={onGone} />
      )}
    </Tile>
  );
}

interface LoadedDetailProps {
  readonly entry: ReportEntry;
  readonly titleId: string;
  readonly back: typeof backToList | undefined;
  readonly onResolved: (messageId: string, message: string) => void;
  readonly onGone: () => void;
}

function LoadedDetail({ entry, titleId, back, onResolved, onGone }: LoadedDetailProps) {
  const showToast = useToast();
  const [dialog, setDialog] = useState<'delete' | 'suspend' | null>(null);
  const done = (message: string) => {
    setDialog(null);
    onResolved(entry.messageId, message);
  };

  const ignore = useMutation({
    mutationFn: () => reportsApi.ignore(entry.messageId),
    onSuccess: () => {
      done('Denúncias ignoradas. A mensagem continua no diário.');
    },
    onError: (error) => {
      showToast(reportFailureMessage(error));
      if (isReportRefusal(error, 'notFound')) {
        onGone();
      }
    },
  });

  const facts: readonly (readonly [string, string])[] = [
    ['Diário', entry.diary.title],
    ['Autor', `@${entry.author.nickname}`],
    ['Enviada em', formatReportInstant(entry.sentAt)],
    ['Primeira denúncia', formatReportInstant(entry.firstReportedAt)],
    ['Denúncias', String(entry.reporters.length)],
    ['Denunciada por', entry.reporters.map((reporter) => `@${reporter}`).join(', ')],
  ];

  return (
    <>
      <DiaryHeader titleId={titleId} title="Mensagem denunciada" back={back} />
      {/* A focusable region, so a keyboard scrolls it when it is taller than the tile. */}
      <div role="region" aria-label="Detalhes da denúncia" tabIndex={0} className="-mx-2 flex min-h-0 flex-1 flex-col gap-4 px-2 scroll-inside">
        <div className="flex items-start gap-2.5">
          <MessageBubble message={{ author: entry.author, text: entry.text, createdAt: entry.sentAt, editedAt: null }} />
        </div>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[0.9375rem]">
          {facts.map(([term, value]) => (
            <div key={term} className="contents">
              <dt className="text-green-gray">{term}</dt>
              <dd className="wrap-break-word">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="flex flex-none flex-wrap items-center gap-2.5">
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
          Excluir mensagem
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
      </div>
      {dialog === 'delete' && (
        <DeleteReportedMessageDialog
          entry={entry}
          onCancel={() => {
            setDialog(null);
          }}
          onDone={done}
          onGone={onGone}
        />
      )}
      {dialog === 'suspend' && (
        <SuspendDialog
          entry={entry}
          onCancel={() => {
            setDialog(null);
          }}
          onDone={done}
          onGone={onGone}
        />
      )}
    </>
  );
}
