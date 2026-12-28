import { type RefObject, useId } from 'react';

import { Button } from '../../../components/Button';
import { BodyState } from '../../diarios/diaryParts';
import { DiaryIcon } from '../../diarios/diaryIcons';
import { noStaffAccessMessage } from '../api/adminErrors';
import type { BugView } from '../gestaoPaths';
import { ItemCard } from './bugParts';
import { formatBugInstant, reportByline, similarLabel, viewLabels } from './bugFormat';
import type { useTriageList } from './bugsApi';
import { type TriagedReport, blockedLabel, isBugRefusal, kindLabel } from './bugsContract';

interface BugReportListProps {
  readonly view: BugView;
  readonly list: ReturnType<typeof useTriageList>;
  /** The view's reports the filters keep. */
  readonly reports: readonly TriagedReport[];
  /** Whether any filter is on: an empty list then says so. */
  readonly filtered: boolean;
  /** A report's address, the view and the filters kept. */
  readonly hrefOf: (reportId: string) => string;
  /** The report open beside the list, from `md`. */
  readonly selectedId: string | undefined;
  readonly titleRef: RefObject<HTMLHeadingElement | null>;
  readonly className?: string;
}

const emptyStates: Readonly<Record<BugView, { readonly title: string; readonly hint: string }>> = {
  untriaged: { title: 'Nenhum relato para triar.', hint: 'O que os testadores mandarem pela aba «Relatar problema» aparece aqui.' },
  linked: { title: 'Nenhum relato ligado a um problema.', hint: 'Ligue um relato a um problema para ele aparecer aqui.' },
  dismissed: { title: 'Nenhum relato descartado.', hint: 'O que não é bug, ou repete outro relato, fica aqui.' },
};

/**
 * The reports of one view, newest first, as cards (the canvas «Aba Bugs na Gestão»): the
 * reference and the kind, «travou» on the right when the tester got stuck, the text in bold cut
 * at two lines, then who sent it from which page, when, and its problem or its look-alikes. The
 * h2 «Relatos» is for screen readers; from `md` the list scrolls inside its column.
 */
export function BugReportList({ view, list, reports, filtered, hrefOf, selectedId, titleRef, className = '' }: BugReportListProps) {
  const titleId = useId();

  return (
    <section aria-labelledby={titleId} className={`flex min-w-0 flex-col ${className}`}>
      <h2 ref={titleRef} id={titleId} tabIndex={-1} className="sr-only">
        Relatos
      </h2>
      <div className="flex min-h-60 flex-col md:min-h-0 md:flex-1 md:scroll-inside">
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
        ) : reports.length === 0 && filtered ? (
          <BodyState role="status" icon={<DiaryIcon name="flag" />} title="Nenhum relato com esses filtros." hint="Mude ou limpe os filtros acima." />
        ) : reports.length === 0 ? (
          <BodyState role="status" icon={<DiaryIcon name="flag" />} title={emptyStates[view].title} hint={emptyStates[view].hint} />
        ) : (
          <ul aria-label={`Relatos: ${viewLabels[view]}`} className="flex flex-col gap-2 md:pr-1">
            {reports.map((report) => (
              <li key={report.id}>
                <BugReportCard report={report} to={hrefOf(report.id)} selected={report.id === selectedId} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function BugReportCard({ report, to, selected }: { readonly report: TriagedReport; readonly to: string; readonly selected: boolean }) {
  const note = report.problem !== null ? report.problem.reference : report.similarCount > 0 ? similarLabel(report.similarCount) : null;

  return (
    <ItemCard
      to={to}
      selected={selected}
      meta={`${report.reference} · ${kindLabel(report.kind)}`}
      aside={blockedLabel(report.blocked) ?? undefined}
      title={report.text}
      footer={
        <>
          {reportByline(report)} ·{' '}
          <time dateTime={report.createdAt} className="whitespace-nowrap">
            {formatBugInstant(report.createdAt)}
          </time>
          {note !== null && ` · ${note}`}
        </>
      }
    />
  );
}
