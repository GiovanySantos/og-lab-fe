import { type RefObject, useId } from 'react';
import { Link } from 'react-router';

import { Button } from '../../../components/Button';
import { Tile } from '../../../components/Tile';
import { BodyState } from '../../diarios/diaryParts';
import { DiaryIcon } from '../../diarios/diaryIcons';
import { reportPath } from '../gestaoPaths';
import { formatReportInstant, reportCount, reportSummary } from './reportFormat';
import type { useReports } from './reportsApi';
import { type ReportEntry, isReportRefusal, reportId, reportTotal } from './reportsContract';

interface ReportListProps {
  readonly reports: ReturnType<typeof useReports>;
  /** The message open beside the list, from `md`. */
  readonly selectedId: string | undefined;
  readonly titleRef: RefObject<HTMLHeadingElement | null>;
  readonly className?: string;
}

/**
 * The open reports, the most recently reported first: each row the message's text cut at two
 * lines, «@apelido · diário (or fórum › discussão) · dd/mm/aaaa HH:MM» and its number of reports,
 * the whole row a link to the message. A reported partner space's row leads with its newest
 * report's text, then «nome · Parceiro · seção · dd/mm/aaaa HH:MM» (the newest report). From `md`
 * it takes the five left columns and scrolls inside.
 */
export function ReportList({ reports, selectedId, titleRef, className = '' }: ReportListProps) {
  const titleId = useId();
  const entries = reports.data ?? [];

  return (
    <Tile tone="deep-green" labelledBy={titleId} className={className}>
      <div className="flex min-h-11 flex-wrap items-center gap-x-2.5">
        <h2 ref={titleRef} id={titleId} tabIndex={-1} className="flex-1 text-card-title font-bold">
          Denúncias abertas
        </h2>
        <p className="text-sm whitespace-nowrap">
          {reports.data === undefined ? '' : entries.length === 1 ? '1 aberta' : `${String(entries.length)} abertas`}
        </p>
      </div>
      <div className="flex min-h-80 flex-col md:min-h-0 md:flex-1 md:scroll-inside">
        {reports.isPending ? (
          <BodyState role="status" icon={<DiaryIcon name="flag" />} title="Carregando denúncias…" />
        ) : reports.isError ? (
          isReportRefusal(reports.error, 'forbidden') ? (
            <BodyState role="alert" icon={<DiaryIcon name="alert" />} title="Sua conta não tem acesso à gestão." />
          ) : (
            <BodyState
              role="alert"
              icon={<DiaryIcon name="alert" />}
              title="Não foi possível carregar as denúncias."
              hint="Tente de novo em alguns segundos."
            >
              <Button
                variant="secondary"
                onClick={() => {
                  void reports.refetch();
                }}
              >
                Tentar novamente
              </Button>
            </BodyState>
          )
        ) : entries.length === 0 ? (
          <BodyState
            role="status"
            icon={<DiaryIcon name="flag" />}
            title="Nenhuma denúncia aberta."
            hint="O que os membros denunciarem nos diários, nas discussões e nos parceiros vai aparecer aqui."
          />
        ) : (
          <ul aria-label="Mensagens denunciadas" className="flex flex-col gap-2 md:pr-1">
            {entries.map((entry) => (
              <li key={reportId(entry)}>
                <ReportRow entry={entry} selected={reportId(entry) === selectedId} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </Tile>
  );
}

function ReportRow({ entry, selected }: { readonly entry: ReportEntry; readonly selected: boolean }) {
  const count = reportTotal(entry);
  const summary = reportSummary(entry);

  return (
    <Link
      to={reportPath(reportId(entry))}
      aria-current={selected ? 'page' : undefined}
      className={`flex min-h-18 items-center gap-3 rounded-[1.375rem] border border-transparent py-3 pr-3 pl-4 -outline-offset-2 ${selected ? 'bg-off-white/14 forced-colors:border-2 forced-colors:border-[Highlight]' : 'bg-plant-black/28 hover:bg-plant-black/44'}`}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="line-clamp-2 wrap-anywhere">{summary.text}</span>{' '}
        <span className="text-sm wrap-break-word">
          {summary.line} ·{' '}
          <time dateTime={summary.at} className="whitespace-nowrap">
            {formatReportInstant(summary.at)}
          </time>
        </span>
      </span>
      <span
        aria-hidden="true"
        className="inline-grid h-7 min-w-7 flex-none place-items-center rounded-full border border-transparent bg-alert-surface px-2 text-sm font-semibold"
      >
        {count}
      </span>
      <span className="sr-only">, {reportCount(count)}</span>
    </Link>
  );
}
