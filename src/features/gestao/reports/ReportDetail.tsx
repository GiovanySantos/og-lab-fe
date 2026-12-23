import { type ReactNode, useId } from 'react';

import { TextLink } from '../../../components/TextLink';
import { Tile } from '../../../components/Tile';
import { BodyState, DiaryHeader, MessageBubble, NicknameAvatar } from '../../diarios/diaryParts';
import { PhotoMessageBody } from '../../diarios/MessagePhoto';
import { DiaryIcon } from '../../diarios/diaryIcons';
import { parceirosPaths } from '../../parceiros/parceirosPaths';
import { gestaoPaths } from '../gestaoPaths';
import { formatReportInstant, partnerSource, reportPlace, reportTitle } from './reportFormat';
import { type MessageReportEntry, type PartnerReportEntry, type ReportEntry, reportId } from './reportsContract';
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
 * admin cannot be suspended: a short note stands in place of that button. A reported partner
 * space shows its facts and what each member wrote, with «Ignorar» and «Pausar espaço».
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
        <LoadedDetail key={reportId(entry)} entry={entry} titleId={titleId} back={back} onResolved={onResolved} onGone={onGone} />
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
      <DiaryHeader titleId={titleId} title={reportTitle(entry)} back={back} />
      {/* A focusable region, so a keyboard scrolls it when it is taller than the tile. */}
      <div role="region" aria-label="Detalhes da denúncia" tabIndex={0} className="-mx-2 flex min-h-0 flex-1 flex-col gap-4 px-2 scroll-inside">
        <ReportFacts entry={entry} />
      </div>
      <div className="flex flex-none flex-wrap items-center gap-2.5">{actions}</div>
      {dialogs}
    </>
  );
}

/** What the detail and the panel's dialog show of a report: a message's or a partner space's facts. */
export function ReportFacts({ entry }: { readonly entry: ReportEntry }) {
  return entry.source === 'partner' ? <PartnerReportFacts entry={entry} /> : <MessageReportFacts entry={entry} />;
}

/**
 * The reported message's bubble (its photo, a thumbnail that opens the viewer, and its text under
 * it when it has one), then «Diário» or «Discussão» (with «Abertura» for the message
 * that opened it), «Autor», the dates, the count and who reported it.
 */
function MessageReportFacts({ entry }: { readonly entry: MessageReportEntry }) {
  const place = reportPlace(entry);
  const facts: readonly (readonly [string, string])[] = [
    [place.term, place.name],
    ...(entry.source === 'discussion' && entry.isOpening ? [['Mensagem', 'Abertura da discussão'] as const] : []),
    ['Autor', `@${entry.author.nickname}`],
    ['Enviada em', formatReportInstant(entry.sentAt)],
    ['Primeira denúncia', formatReportInstant(entry.firstReportedAt)],
    ['Denúncias', String(entry.reporters.length)],
    ['Denunciada por', entry.reporters.map((reporter) => `@${reporter}`).join(', ')],
  ];

  return (
    <>
      <div className="flex items-start gap-2.5">
        {entry.image === null ? (
          <MessageBubble message={{ author: entry.author, text: entry.text, createdAt: entry.sentAt, editedAt: null }} />
        ) : (
          <>
            <NicknameAvatar nickname={entry.author.nickname} />
            <PhotoMessageBody
              size="thumb"
              message={{ author: entry.author, text: entry.text, image: entry.image, createdAt: entry.sentAt, editedAt: null }}
            />
          </>
        )}
      </div>
      <FactList facts={facts} />
    </>
  );
}

function FactList({ facts }: { readonly facts: readonly (readonly [string, ReactNode])[] }) {
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-4 gap-y-1.5 text-[0.9375rem]">
      {facts.map(([term, value]) => (
        <div key={term} className="contents">
          <dt className="text-green-gray">{term}</dt>
          <dd className="wrap-break-word">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * A reported partner space (contracts/diaries/v1/, readings chosen 17): «Origem» («Parceiro ·
 * seção»), «Parceiro» (its name, a link to its page), «Responsável»,
 * «Situação» (on the air or paused), the first report and the count, then what each member wrote,
 * oldest first.
 */
function PartnerReportFacts({ entry }: { readonly entry: PartnerReportEntry }) {
  const headingId = useId();
  const facts: readonly (readonly [string, ReactNode])[] = [
    ['Origem', partnerSource(entry)],
    ['Parceiro', <TextLink to={parceirosPaths.partner(entry.partner.id)}>{entry.partner.name}</TextLink>],
    ['Responsável', `@${entry.owner.nickname}`],
    ['Situação', entry.partner.paused ? 'Pausado pela moderação' : 'No ar'],
    ['Primeira denúncia', formatReportInstant(entry.firstReportedAt)],
    ['Denúncias', String(entry.reports.length)],
  ];

  return (
    <>
      <FactList facts={facts} />
      <section aria-labelledby={headingId} className="flex flex-col gap-2">
        <h3 id={headingId} className="font-semibold">
          O que os membros relataram
        </h3>
        <ul className="flex flex-col gap-2">
          {entry.reports.map((report) => (
            <li key={`${report.reporter}:${report.reportedAt}`} className="flex flex-col gap-1 rounded-[1.375rem] border border-transparent bg-plant-black/28 px-4 py-3">
              <p className="text-sm text-green-gray">
                @{report.reporter} ·{' '}
                <time dateTime={report.reportedAt} className="whitespace-nowrap">
                  {formatReportInstant(report.reportedAt)}
                </time>
              </p>
              <p className="wrap-anywhere">{report.text}</p>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
