import { useQuery } from '@tanstack/react-query';

import { requestJson } from '../../../lib/http';
import { useSession } from '../../auth/useSession';
import {
  type OpenedReport,
  type Problem,
  type ProblemFields,
  type ReportTriage,
  type TriageView,
  parseOpenedReportBody,
  parseProblemBody,
  parseProblemDetail,
  parseProblems,
  parseTriageList,
  parseTriageSummary,
} from './bugsContract';

/** Beta v1's triage routes (`contracts/beta/v1/`, «Triage»), on the app's own origin. */
export const bugPaths = {
  summary: '/admin/beta/summary',
  reports: (view: TriageView) => `/admin/beta/reports?view=${view}`,
  report: (id: string) => `/admin/beta/reports/${encodeURIComponent(id)}`,
  triage: (id: string) => `/admin/beta/reports/${encodeURIComponent(id)}/triage`,
  problems: '/admin/beta/problems',
  problem: (id: string) => `/admin/beta/problems/${encodeURIComponent(id)}`,
} as const;

/** Under `['admin']`, as every staff read; a triage or a saved problem invalidates `all`. */
export const bugKeys = {
  all: ['admin', 'bugs'] as const,
  summary: ['admin', 'bugs', 'summary'] as const,
  reports: (view: TriageView) => ['admin', 'bugs', 'reports', view] as const,
  report: (id: string) => ['admin', 'bugs', 'report', id] as const,
  problems: ['admin', 'bugs', 'problems'] as const,
  problem: (id: string) => ['admin', 'bugs', 'problem', id] as const,
};

/**
 * The untriaged reports, for the counter beside «Gestão» in the menu: a number for an admin
 * once the backend answered, `null` for anyone else (who sends no request), while it loads and
 * when it fails, such as before the session's second factor. Nothing else tells the team about
 * a new report: no e-mail (owner, 2026-12-28).
 */
export function useUntriagedBugCount(): number | null {
  const { state } = useSession();
  const admin = state.status === 'signedIn' && state.user.isAdmin;
  const summary = useQuery({
    queryKey: bugKeys.summary,
    queryFn: ({ signal }) => requestJson('GET', bugPaths.summary, { parse: parseTriageSummary, signal }),
    enabled: admin,
    retry: false,
  });

  return admin && summary.data !== undefined ? summary.data : null;
}

/** One view of the reports, with the three views' counts. */
export function useTriageList(view: TriageView) {
  return useQuery({
    queryKey: bugKeys.reports(view),
    queryFn: ({ signal }) => requestJson('GET', bugPaths.reports(view), { parse: parseTriageList, signal }),
  });
}

/** A report opened, with what the app captured; nothing is asked for no id. */
export function useOpenedReport(id: string | undefined) {
  return useQuery({
    queryKey: bugKeys.report(id ?? ''),
    queryFn: ({ signal }) => requestJson('GET', bugPaths.report(id ?? ''), { parse: parseOpenedReportBody, signal }),
    enabled: id !== undefined,
    retry: false,
  });
}

export function useProblems() {
  return useQuery({
    queryKey: bugKeys.problems,
    queryFn: ({ signal }) => requestJson('GET', bugPaths.problems, { parse: parseProblems, signal }),
  });
}

/** A problem and its reports; nothing is asked for no id. */
export function useProblem(id: string | undefined) {
  return useQuery({
    queryKey: bugKeys.problem(id ?? ''),
    queryFn: ({ signal }) => requestJson('GET', bugPaths.problem(id ?? ''), { parse: parseProblemDetail, signal }),
    enabled: id !== undefined,
    retry: false,
  });
}

/** Writes are never cancelled from the screen: once sent, their answer always lands. */
function writeSignal(): AbortSignal {
  return new AbortController().signal;
}

export const bugsApi = {
  triage: (id: string, triage: ReportTriage): Promise<OpenedReport> =>
    requestJson('PUT', bugPaths.triage(id), { body: triage, parse: parseOpenedReportBody, signal: writeSignal() }),
  createProblem: (fields: ProblemFields): Promise<Problem> =>
    requestJson('POST', bugPaths.problems, { body: fields, parse: parseProblemBody, signal: writeSignal() }),
  saveProblem: (id: string, fields: ProblemFields): Promise<Problem> =>
    requestJson('PUT', bugPaths.problem(id), { body: fields, parse: parseProblemBody, signal: writeSignal() }),
};
