import { useId } from 'react';

import { Button } from '../../../components/Button';
import { ButtonLink } from '../../../components/ButtonLink';
import { Tile, TileTitle } from '../../../components/Tile';
import { gestaoPaths } from '../gestaoPaths';
import { formatReportInstant, reportCount, reportSummary } from '../reports/reportFormat';
import type { useReports } from '../reports/reportsApi';
import { type ReportEntry, isReportRefusal, reportId, reportTotal } from '../reports/reportsContract';

interface ReportsTileProps {
  readonly reports: ReturnType<typeof useReports>;
  /** Opens the message («Mensagem denunciada»). */
  readonly onOpen: (entry: ReportEntry) => void;
  readonly className?: string;
}

/** How many reports the tile shows; «Revisar» leads to the rest. */
const shownReports = 2;

/**
 * «Denúncias»: gold while any report is open, so it is seen first; the dark tile otherwise. «N
 * abertas» (messages and partner spaces alike), «Revisar ›» to the «Denúncias» screen, and the two
 * most recently reported, each a button that opens it over the panel.
 */
export function ReportsTile({ reports, onOpen, className = '' }: ReportsTileProps) {
  const titleId = useId();
  const entries = reports.data ?? [];
  const open = entries.length > 0;

  return (
    <Tile tone={open ? 'gold' : 'dark'} labelledBy={titleId} className={className}>
      <div className="flex min-h-11 flex-wrap items-center gap-2.5">
        <TileTitle id={titleId}>Denúncias</TileTitle>
        {open && (
          <span className="inline-flex h-7 flex-none items-center rounded-full border border-transparent bg-tile-dark px-2.5 text-sm font-bold whitespace-nowrap text-off-white">
            {entries.length === 1 ? '1 aberta' : `${String(entries.length)} abertas`}
          </span>
        )}
        <ButtonLink to={gestaoPaths.reports} variant={open ? 'on-gold' : 'secondary'} className="ml-auto gap-1.5">
          Revisar <span aria-hidden="true">›</span>
        </ButtonLink>
      </div>
      {reports.isPending ? (
        <p role="status" className="text-sm">
          Carregando denúncias…
        </p>
      ) : reports.isError ? (
        <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {isReportRefusal(reports.error, 'forbidden') ? (
            <p>Sua conta não tem acesso à gestão.</p>
          ) : (
            <>
              <p>Não foi possível carregar as denúncias.</p>
              <Button
                variant="secondary"
                onClick={() => {
                  void reports.refetch();
                }}
              >
                Tentar novamente
              </Button>
            </>
          )}
        </div>
      ) : open ? (
        <ul aria-label="Mensagens denunciadas" className="flex flex-col gap-1.5">
          {entries.slice(0, shownReports).map((entry) => (
            <li key={reportId(entry)}>
              <ReportRow entry={entry} onOpen={onOpen} />
            </li>
          ))}
        </ul>
      ) : (
        <p role="status" className="text-sm text-green-gray">
          Nenhuma denúncia aberta.
        </p>
      )}
    </Tile>
  );
}

function ReportRow({ entry, onOpen }: { readonly entry: ReportEntry; readonly onOpen: (entry: ReportEntry) => void }) {
  const count = reportTotal(entry);
  const summary = reportSummary(entry);

  return (
    <button
      type="button"
      onClick={() => {
        onOpen(entry);
      }}
      className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-[1.375rem] border border-transparent bg-tile-dark/14 py-2 pr-3 pl-4 text-left -outline-offset-2 hover:bg-tile-dark/24"
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-[0.9375rem] font-semibold">{summary.text}</span>
        <span className="truncate text-sm">
          {summary.line} · <time dateTime={summary.at}>{formatReportInstant(summary.at)}</time>
        </span>
      </span>
      <span
        aria-hidden="true"
        className="inline-grid h-7 min-w-7 flex-none place-items-center rounded-full border border-transparent bg-alert-surface px-2 text-sm font-semibold text-off-white"
      >
        {count}
      </span>
      <span className="sr-only">, {reportCount(count)}</span>
    </button>
  );
}
