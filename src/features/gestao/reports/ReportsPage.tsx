import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router';

import { ToastProvider } from '../../../components/Toast';
import { useToast } from '../../../components/toastContext';
import { useMediaQuery } from '../../../lib/useMediaQuery';
import { GestaoHeader } from '../GestaoHeader';
import { gestaoPaths, reportPath } from '../gestaoPaths';
import { ReportDetail } from './ReportDetail';
import { ReportList } from './ReportList';
import { reportKeys, useReports } from './reportsApi';
import { type ReportEntry, reportId } from './reportsContract';

/** The side-by-side layout, from `md` (48rem), as Diários. */
const wideQuery = '(min-width: 48rem)';

/**
 * «Gestão» › «Denúncias» (docs/specs/diaries.md, «Reports and moderation»), admins only (the
 * route sits behind `RequireAdmin`, and og-lab-be checks the role on every request). From `md`
 * the open reports (five columns) and the message chosen (seven) side by side, under the header,
 * as tall as the window; the first report opens there. Below `md` the list and the message are
 * separate screens, `/gestao/denuncias` and `/gestao/denuncias/:messageId`.
 */
export function ReportsPage() {
  return (
    <ToastProvider>
      <Reports />
    </ToastProvider>
  );
}

function Reports() {
  const { messageId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const wide = useMediaQuery(wideQuery, true);
  const reports = useReports();
  const listTitleRef = useRef<HTMLHeadingElement>(null);
  const entries = reports.data ?? [];
  const first = entries[0];
  const open = entries.find((entry) => reportId(entry) === messageId);

  // From `md`, `/gestao/denuncias` shows the first report beside the list.
  useEffect(() => {
    if (wide && messageId === undefined && first !== undefined) {
      void navigate(reportPath(reportId(first)), { replace: true });
    }
  }, [wide, messageId, first, navigate]);

  const resolved = (id: string, message: string) => {
    const remaining = entries.filter((entry) => reportId(entry) !== id);
    const index = entries.findIndex((entry) => reportId(entry) === id);
    const next = remaining[Math.min(Math.max(index, 0), remaining.length - 1)];

    queryClient.setQueryData<readonly ReportEntry[]>(reportKeys.list, remaining);
    void queryClient.invalidateQueries({ queryKey: reportKeys.list });
    showToast(message);
    // From `md` the next report opens and focus waits on the list's heading; on a phone, back to the list.
    void navigate(wide && next !== undefined ? reportPath(reportId(next)) : gestaoPaths.reports, { replace: true });
    if (wide) {
      listTitleRef.current?.focus();
    }
  };

  const showList = wide || messageId === undefined;
  const showDetail = wide || messageId !== undefined;

  return (
    <>
      <title>Denúncias · Gestão · OGLAB</title>
      <GestaoHeader
        title="Denúncias"
        subtitle="Denúncias dos diários, das discussões e dos parceiros, da mais recente à mais antiga."
        focusPath={wide ? gestaoPaths.reports : (messageId ?? gestaoPaths.reports)}
      />
      <div className="mt-6 flex flex-col gap-2.5 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-[minmax(0,1fr)] short:mt-3">
        {showList && (
          <ReportList
            reports={reports}
            selectedId={wide ? messageId : undefined}
            titleRef={listTitleRef}
            className="md:col-span-5 md:min-h-0"
          />
        )}
        {showDetail && (
          <ReportDetail
            entry={open}
            loading={reports.isPending}
            missing={messageId !== undefined && reports.isSuccess && open === undefined}
            standalone={!wide}
            onResolved={resolved}
            onGone={() => {
              void queryClient.invalidateQueries({ queryKey: reportKeys.list });
            }}
            className="md:col-span-7 md:min-h-0"
          />
        )}
      </div>
    </>
  );
}
