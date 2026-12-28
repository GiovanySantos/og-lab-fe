import { type RefObject, useId } from 'react';
import { Link } from 'react-router';

import { Button } from '../../../components/Button';
import { Tile } from '../../../components/Tile';
import { BodyState } from '../../diarios/diaryParts';
import { DiaryIcon } from '../../diarios/diaryIcons';
import { noStaffAccessMessage } from '../api/adminErrors';
import { type BugView, bugReportPath, bugViewPath } from '../gestaoPaths';
import { formatBugInstant, reportByline, reportHeadline, similarLabel } from './bugFormat';
import type { useTriageList } from './bugsApi';
import { type TriagedReport, isBugRefusal } from './bugsContract';

interface BugReportListProps {
  readonly view: BugView;
  readonly list: ReturnType<typeof useTriageList>;
  /** The report open beside the list, from `md`. */
  readonly selectedId: string | undefined;
  readonly titleRef: RefObject<HTMLHeadingElement | null>;
  readonly className?: string;
}

const viewLabels: Readonly<Record<BugView, string>> = { untriaged: 'Sem problema', linked: 'Ligados', dismissed: 'Descartados' };
const views: readonly BugView[] = ['untriaged', 'linked', 'dismissed'];

const emptyStates: Readonly<Record<BugView, { readonly title: string; readonly hint: string }>> = {
  untriaged: { title: 'Nenhum relato para triar.', hint: 'O que os testadores mandarem pela aba «Relatar problema» aparece aqui.' },
  linked: { title: 'Nenhum relato ligado a um problema.', hint: 'Ligue um relato a um problema para ele aparecer aqui.' },
  dismissed: { title: 'Nenhum relato descartado.', hint: 'O que não é bug, ou repete outro relato, fica aqui.' },
};

/**
 * The reports of one view, newest first, with the three views as links that carry their counts:
 * «Sem problema» (the triage's queue), «Ligados» and «Descartados». Each row is the report's
 * reference, kind and whether the tester got stuck, its text cut at two lines, who sent it from
 * which page and when, and its problem or its similar reports. From `md` it takes the five left
 * columns and scrolls inside.
 */
export function BugReportList({ view, list, selectedId, titleRef, className = '' }: BugReportListProps) {
  const titleId = useId();
  const reports = list.data?.reports ?? [];

  return (
    <Tile tone="deep-green" labelledBy={titleId} className={className}>
      <h2 ref={titleRef} id={titleId} tabIndex={-1} className="text-card-title font-bold">
        Relatos
      </h2>
      <nav aria-label="Situação dos relatos">
        <ul className="flex flex-wrap gap-1.5">
          {views.map((option) => {
            const count = list.data?.counts[option];
            return (
              <li key={option}>
                <Link
                  to={bugViewPath(option)}
                  aria-current={option === view ? 'page' : undefined}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-full border border-transparent px-3.5 text-sm font-semibold ${option === view ? 'bg-off-white text-plant-black forced-colors:border-[Highlight]' : 'bg-plant-black/28 hover:bg-plant-black/44'}`}
                >
                  {viewLabels[option]}
                  {count !== undefined && <span>{count}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="flex min-h-80 flex-col md:min-h-0 md:flex-1 md:scroll-inside">
        {list.isPending ? (
          <BodyState role="status" icon={<DiaryIcon name="flag" />} title="Carregando relatos…" />
        ) : list.isError ? (
          isBugRefusal(list.error, 'forbidden') ? (
            <BodyState role="alert" icon={<DiaryIcon name="alert" />} title={noStaffAccessMessage} />
          ) : (
            <BodyState role="alert" icon={<DiaryIcon name="alert" />} title="Não foi possível carregar os relatos." hint="Tente de novo em alguns segundos.">
              <Button
                variant="secondary"
                onClick={() => {
                  void list.refetch();
                }}
              >
                Tentar novamente
              </Button>
            </BodyState>
          )
        ) : reports.length === 0 ? (
          <BodyState role="status" icon={<DiaryIcon name="flag" />} title={emptyStates[view].title} hint={emptyStates[view].hint} />
        ) : (
          <ul aria-label={`Relatos: ${viewLabels[view]}`} className="flex flex-col gap-2 md:pr-1">
            {reports.map((report) => (
              <li key={report.id}>
                <BugReportRow report={report} view={view} selected={report.id === selectedId} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </Tile>
  );
}

function BugReportRow({ report, view, selected }: { readonly report: TriagedReport; readonly view: BugView; readonly selected: boolean }) {
  const aside = report.problem !== null ? report.problem.reference : report.similarCount > 0 ? similarLabel(report.similarCount) : null;

  return (
    <Link
      to={bugReportPath(report.id, view)}
      aria-current={selected ? 'page' : undefined}
      className={`flex min-h-18 flex-col gap-1 rounded-[1.375rem] border border-transparent py-3 pr-3 pl-4 -outline-offset-2 ${selected ? 'bg-off-white/14 forced-colors:border-2 forced-colors:border-[Highlight]' : 'bg-plant-black/28 hover:bg-plant-black/44'}`}
    >
      <span className="text-sm font-semibold">{reportHeadline(report)}</span>
      <span className="line-clamp-2 wrap-anywhere">{report.text}</span>
      <span className="text-sm wrap-anywhere">
        {reportByline(report)} ·{' '}
        <time dateTime={report.createdAt} className="whitespace-nowrap">
          {formatBugInstant(report.createdAt)}
        </time>
        {aside !== null && ` · ${aside}`}
      </span>
    </Link>
  );
}
