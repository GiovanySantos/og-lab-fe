import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router';

import { ToastProvider } from '../../../components/Toast';
import { useToast } from '../../../components/toastContext';
import { useMediaQuery } from '../../../lib/useMediaQuery';
import { GestaoHeader } from '../GestaoHeader';
import { type BugView, gestaoPaths, readBugView } from '../gestaoPaths';
import { BugReportDetail } from './BugReportDetail';
import { BugReportList } from './BugReportList';
import { BugsTabs } from './BugsTabs';
import { CountPills, FilterBar } from './bugParts';
import { distinctSorted, filterReports, kindParams, readReportFilters, withParams } from './bugFilters';
import { reportKinds } from '../../beta/betaContract';
import { areaOfPage, viewLabels } from './bugFormat';
import { bugKeys, useTriageList } from './bugsApi';
import { type OpenedReport, triageViews } from './bugsContract';

/** The side-by-side layout, from `md` (48rem), as «Denúncias». */
const wideQuery = '(min-width: 48rem)';

function viewOf(report: OpenedReport): BugView {
  return report.problem !== null ? 'linked' : report.dismissed ? 'dismissed' : 'untriaged';
}

/**
 * «Gestão» › «Bugs» › «Relatos» (owner, 2026-12-28, the canvas «Aba Bugs na Gestão»): the
 * closed beta's reports, for the admins to triage, never a conversation with the tester. From
 * `md` the view's list (five columns) and the report chosen (seven) side by side; the first report
 * opens there. Below `md` the list and the report are separate screens. A report triaged out of
 * the view leaves the list, and the next one opens.
 */
export function BugReportsPage() {
  return (
    <ToastProvider>
      <BugReports />
    </ToastProvider>
  );
}

function BugReports() {
  const { reportId } = useParams();
  const [params] = useSearchParams();
  const view = readBugView(params.get('vista'));
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const wide = useMediaQuery(wideQuery, true);
  const { search } = useLocation();
  const filters = readReportFilters(params);
  const list = useTriageList(view);
  const listTitleRef = useRef<HTMLHeadingElement>(null);
  const viewReports = list.data?.reports ?? [];
  const reports = filterReports(viewReports, filters);
  const first = reports[0];
  const filtered = filters.kind !== null || filters.blockedOnly || filters.area !== null;
  // A report's address keeps the view and the filters, so the list beside it stays the same.
  const hrefOf = (id: string) => `${gestaoPaths.bugs}/relatos/${encodeURIComponent(id)}${search}`;
  const listHref = (changes: Readonly<Record<string, string | null>>) => `${gestaoPaths.bugs}${withParams(search, changes)}`;
  const setFilter = (changes: Readonly<Record<string, string | null>>) => {
    void navigate(listHref(changes), { replace: true });
  };

  // From `md`, the first report the filters keep opens beside the list.
  useEffect(() => {
    if (wide && reportId === undefined && first !== undefined) {
      void navigate(`${gestaoPaths.bugs}/relatos/${encodeURIComponent(first.id)}${search}`, { replace: true });
    }
  }, [wide, reportId, first, search, navigate]);

  const triaged = (report: OpenedReport, message: string) => {
    queryClient.setQueryData(bugKeys.report(report.id), report);
    void queryClient.invalidateQueries({ queryKey: bugKeys.all });
    showToast(message);
    if (viewOf(report) === view) {
      return;
    }
    const index = reports.findIndex((entry) => entry.id === report.id);
    const remaining = reports.filter((entry) => entry.id !== report.id);
    const next = remaining[Math.min(Math.max(index, 0), remaining.length - 1)];
    // From `md` the next report opens and focus waits on the list's heading; on a phone, back to the list.
    void navigate(wide && next !== undefined ? hrefOf(next.id) : listHref({}), { replace: true });
    if (wide) {
      listTitleRef.current?.focus();
    }
  };

  const showList = wide || reportId === undefined;
  const showDetail = wide || reportId !== undefined;

  const counts = list.data?.counts;

  return (
    <>
      <title>Bugs · Gestão · OGLAB</title>
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between md:gap-6">
        <div className="min-w-0 md:flex-1">
          <GestaoHeader
            title="Bugs"
            subtitle="Os relatos enviados pela aba «Relatar problema». Cada relato vai para um problema, e o problema guarda a causa de raiz."
            focusPath={wide ? gestaoPaths.bugs : (reportId ?? gestaoPaths.bugs)}
          />
        </div>
        {showList && <BugsTabs />}
      </div>
      {/* On a phone an open item is a screen of its own: the views and filters stay with the list. */}
      {showList && (
        <>
      <CountPills
        label="Situação dos relatos"
        options={triageViews.map((option) => ({
          key: option,
          label: viewLabels[option],
          to: listHref({ vista: option === 'untriaged' ? null : option === 'linked' ? 'ligados' : 'descartados' }),
          count: counts?.[option],
          current: option === view,
        }))}
      >
        <FilterBar
          label="Filtros dos relatos"
          choices={[
            {
              name: 'tipo',
              label: 'Tipo',
              value: filters.kind === null ? '' : kindParams[filters.kind],
              options: reportKinds.map((option) => ({ value: kindParams[option.value], label: option.label })),
              onChange: (value) => {
                setFilter({ tipo: value });
              },
            },
            {
              name: 'area',
              label: 'Área',
              value: filters.area ?? '',
              options: distinctSorted([...viewReports.map((report) => areaOfPage(report.page)), ...(filters.area === null ? [] : [filters.area])]).map((area) => ({ value: area, label: area })),
              onChange: (value) => {
                setFilter({ area: value });
              },
            },
          ]}
          toggle={{
            label: 'Só quem travou',
            pressed: filters.blockedOnly,
            onToggle: () => {
              setFilter({ travou: filters.blockedOnly ? null : '1' });
            },
          }}
        />
      </CountPills>
        </>
      )}
      <div className="mt-4 flex flex-col gap-2.5 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-[minmax(0,1fr)] short:mt-2">
        {showList && (
          <BugReportList view={view} list={list} reports={reports} filtered={filtered} hrefOf={hrefOf} selectedId={wide ? reportId : undefined} titleRef={listTitleRef} className="md:col-span-5 md:min-h-0 lg:col-span-4" />
        )}
        {showDetail && (
          <BugReportDetail
            reportId={reportId}
            backTo={listHref({})}
            listLoading={list.isPending}
            standalone={!wide}
            onTriaged={triaged}
            onGone={() => {
              void queryClient.invalidateQueries({ queryKey: bugKeys.all });
            }}
            className="md:col-span-7 md:min-h-0 lg:col-span-8"
          />
        )}
      </div>
    </>
  );
}
