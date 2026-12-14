import { useId } from 'react';

import { Tile } from '../../../components/Tile';
import { BodyState, DiaryHeader, MessageBubble } from '../../diarios/diaryParts';
import { DiaryIcon } from '../../diarios/diaryIcons';
import { gestaoPaths } from '../gestaoPaths';
import { formatReportInstant, reportPlace } from './reportFormat';
import type { ReportEntry } from './reportsContract';
import { useReportActions } from './useReportActions';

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
 * and the actions «Ignorar», «Excluir mensagem» (for a discussion's, «Remover mensagem» or
 * «Remover discussão») and «Suspender @apelido». An author who is an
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
  const { actions, dialogs } = useReportActions(entry, onResolved, onGone);

  return (
    <>
      <DiaryHeader titleId={titleId} title="Mensagem denunciada" back={back} />
      {/* A focusable region, so a keyboard scrolls it when it is taller than the tile. */}
      <div role="region" aria-label="Detalhes da denúncia" tabIndex={0} className="-mx-2 flex min-h-0 flex-1 flex-col gap-4 px-2 scroll-inside">
        <ReportFacts entry={entry} />
      </div>
      <div className="flex flex-none flex-wrap items-center gap-2.5">{actions}</div>
      {dialogs}
    </>
  );
}

/**
 * The reported message's bubble, then «Diário» or «Discussão» (with «Abertura» for the message
 * that opened it), «Autor», the dates, the count and who reported it.
 */
export function ReportFacts({ entry }: { readonly entry: ReportEntry }) {
  const place = reportPlace(entry);
  const facts: readonly (readonly [string, string])[] = [
    [place.term, place.name],
    ...(entry.isOpening ? [['Mensagem', 'Abertura da discussão'] as const] : []),
    ['Autor', `@${entry.author.nickname}`],
    ['Enviada em', formatReportInstant(entry.sentAt)],
    ['Primeira denúncia', formatReportInstant(entry.firstReportedAt)],
    ['Denúncias', String(entry.reporters.length)],
    ['Denunciada por', entry.reporters.map((reporter) => `@${reporter}`).join(', ')],
  ];

  return (
    <>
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
    </>
  );
}
