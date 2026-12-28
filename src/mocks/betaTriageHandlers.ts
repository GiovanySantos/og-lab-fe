import { HttpResponse, http } from 'msw';

import triageForbidden from '../../contracts/beta/v1/triage-forbidden.json';
import triageInvalid from '../../contracts/beta/v1/triage-invalid-input.json';
import triageNotFound from '../../contracts/beta/v1/triage-not-found.json';
import triageProblems from '../../contracts/beta/v1/triage-problems.default.json';
import triageReport from '../../contracts/beta/v1/triage-report.default.json';
import triageReports from '../../contracts/beta/v1/triage-reports.default.json';
import triageUnavailable from '../../contracts/beta/v1/triage-unavailable.json';
import { bugPaths } from '../features/gestao/bugs/bugsApi';
import {
  type OpenedReport,
  type Problem,
  type ProblemFields,
  type TriageView,
  type TriagedReport,
  parseOpenedReportBody,
  parseProblems,
  parseTriageList,
  problemLayers,
  problemLimits,
  problemStatuses,
  problemTextLength,
  triageViews,
} from '../features/gestao/bugs/bugsContract';
import { hasExactKeys } from '../lib/json';
import { mockAccessCheck, refuseRequest } from './accessCheck';
import { isMockAdmin } from './mockDirectory';
import { refuseBySecondFactor } from './secondFactorGate';
import { bearerToken, fixtureResponse, mockAccountOf } from './sessionHandlers';

/**
 * Beta v1's triage (`contracts/beta/v1/`, «Triage») over an in-memory store, for development and
 * tests: `default` holds R-0042 and R-0041 untriaged (the fixtures'), R-0039 linked to P-07 and
 * R-0040 dismissed; `empty` holds nothing; `error` answers 503; `forbidden` answers 403 to
 * everyone. Counts, similar reports and suggestions are worked out from the store, as the
 * backend does.
 */
export type BetaTriageScenario = 'default' | 'empty' | 'error' | 'forbidden';

export function readBetaTriageScenario(value: string | null): BetaTriageScenario {
  return value === 'empty' || value === 'error' || value === 'forbidden' ? value : 'default';
}

const noStore = { 'Cache-Control': 'no-store' };

/** A report as the store keeps it: an opened report without what is worked out on reading. */
type StoredReport = Omit<OpenedReport, 'problem' | 'similarCount' | 'suggestion' | 'dismissed'> & { problemId: string | null; dismissed: boolean };
type StoredProblem = ProblemFields & { readonly id: string; readonly reference: string; readonly createdAt: string; updatedAt: string };

const opened = parseOpenedReportBody(triageReport.body);
const [listed42, listed41] = parseTriageList(triageReports.body).reports;
const [seedProblem] = parseProblems(triageProblems.body);

function seedReports(): StoredReport[] {
  if (listed42 === undefined || listed41 === undefined || seedProblem === undefined) {
    return [];
  }
  const base: StoredReport = {
    id: opened.id,
    reference: opened.reference,
    createdAt: opened.createdAt,
    kind: opened.kind,
    blocked: opened.blocked,
    text: opened.text,
    page: opened.page,
    nickname: opened.nickname,
    withAccount: opened.withAccount,
    hasImage: opened.hasImage,
    dismissed: false,
    fingerprint: opened.fingerprint,
    imageId: opened.imageId,
    context: opened.context,
    account: opened.account,
    problemId: null,
  };
  return [
    base,
    {
      ...base,
      id: listed41.id,
      reference: listed41.reference,
      createdAt: listed41.createdAt,
      kind: listed41.kind,
      blocked: listed41.blocked,
      text: listed41.text,
      page: listed41.page,
      nickname: listed41.nickname,
      withAccount: listed41.withAccount,
      hasImage: listed41.hasImage,
      fingerprint: '/entrar POST /auth/code 200',
      imageId: null,
      account: null,
      context: { ...base.context, steps: [] },
      problemId: null,
      dismissed: false,
    },
    {
      ...base,
      id: '0c6e2f1a-4b3d-4e5f-8a9b-1c2d3e4f5a40',
      reference: 'R-0040',
      createdAt: '2026-12-27T18:02:00.000Z',
      kind: 'idea',
      blocked: null,
      text: 'Poder fixar um canal no topo da lista.',
      page: '/canais',
      fingerprint: '/canais',
      imageId: null,
      hasImage: false,
      problemId: null,
      dismissed: true,
    },
    {
      ...base,
      id: '0c6e2f1a-4b3d-4e5f-8a9b-1c2d3e4f5a39',
      reference: 'R-0039',
      createdAt: '2026-12-27T10:15:00.000Z',
      blocked: false,
      text: 'A foto não apareceu no diário.',
      imageId: null,
      hasImage: false,
      problemId: seedProblem.id,
      dismissed: false,
    },
  ];
}

function seedProblems(): StoredProblem[] {
  if (seedProblem === undefined) {
    return [];
  }
  const { id, reference, title, layer, area, rootCause, reach, status, pullRequests, createdAt, updatedAt } = seedProblem;
  return [{ id, reference, title, layer, area, rootCause, reach, status, pullRequests, createdAt, updatedAt }];
}

function readFields(data: unknown): ProblemFields | null {
  const keys = ['title', 'layer', 'area', 'rootCause', 'reach', 'status', 'pullRequests'] as const;
  if (!hasExactKeys(data, keys)) {
    return null;
  }
  const strings = keys.map((key) => data[key]);
  const [title, layer, area, rootCause, reach, status, pullRequests] = strings;
  const problemLayer = problemLayers.find((option) => option === layer);
  const problemStatus = problemStatuses.find((option) => option === status);
  if (
    typeof title !== 'string' ||
    typeof area !== 'string' ||
    typeof rootCause !== 'string' ||
    typeof reach !== 'string' ||
    typeof pullRequests !== 'string' ||
    problemLayer === undefined ||
    problemStatus === undefined
  ) {
    return null;
  }
  const length = problemTextLength(title);
  if (
    length < 1 ||
    length > problemLimits.title ||
    problemTextLength(area) > problemLimits.area ||
    problemTextLength(rootCause) > problemLimits.rootCause ||
    problemTextLength(reach) > problemLimits.reach ||
    problemTextLength(pullRequests) > problemLimits.pullRequests
  ) {
    return null;
  }
  return { title: title.trim(), layer: problemLayer, area: area.trim(), rootCause: rootCause.trim(), reach: reach.trim(), status: problemStatus, pullRequests: pullRequests.trim() };
}

type Params = Readonly<Record<string, string | readonly string[] | undefined>>;

function param(params: Params, name: string): string {
  const value = params[name];
  return typeof value === 'string' ? value : '';
}

export function betaTriageHandlers(scenario: BetaTriageScenario = 'default') {
  const reports = scenario === 'default' ? seedReports() : [];
  const problems = scenario === 'default' ? seedProblems() : [];

  const ref = (id: string | null) => {
    const problem = problems.find((entry) => entry.id === id);
    return problem === undefined ? null : { id: problem.id, reference: problem.reference, title: problem.title };
  };
  const newestFirst = (a: { readonly createdAt: string }, b: { readonly createdAt: string }) => b.createdAt.localeCompare(a.createdAt);
  const viewOf = (report: StoredReport): TriageView => (report.problemId !== null ? 'linked' : report.dismissed ? 'dismissed' : 'untriaged');
  const openedOf = (report: StoredReport): OpenedReport => {
    const { problemId, ...rest } = report;
    const same = reports.filter((other) => other.id !== report.id && other.fingerprint === report.fingerprint);
    const suggested = same.filter((other) => other.problemId !== null).sort(newestFirst)[0];
    return { ...rest, problem: ref(problemId), similarCount: same.length, suggestion: ref(suggested?.problemId ?? null) };
  };
  const listed = (report: StoredReport): TriagedReport => {
    const { id, reference, createdAt, kind, blocked, text, page, nickname, withAccount, hasImage, problem, dismissed, similarCount } = openedOf(report);
    return { id, reference, createdAt, kind, blocked, text, page, nickname, withAccount, hasImage, problem, dismissed, similarCount };
  };
  const problemOf = (problem: StoredProblem): Problem => {
    const linked = reports.filter((report) => report.problemId === problem.id);
    return {
      ...problem,
      reportCount: linked.length,
      blockedCount: linked.filter((report) => report.blocked === true).length,
      lastReportAt: [...linked].sort(newestFirst)[0]?.createdAt ?? null,
    };
  };

  const on =
    (route: (request: Request, params: Params) => Response | Promise<Response>) =>
    async ({ request, params }: { readonly request: Request; readonly params: Params }) => {
      if (scenario === 'error') {
        return fixtureResponse(triageUnavailable);
      }
      const refused = await refuseRequest(request, false, mockAccessCheck);
      if (refused !== null) {
        return refused;
      }
      const account = mockAccountOf(bearerToken(request));
      if (scenario === 'forbidden' || account === null || !isMockAdmin(account)) {
        return fixtureResponse(triageForbidden);
      }
      return refuseBySecondFactor(bearerToken(request), account.id) ?? route(request, params);
    };

  return [
    http.get(
      bugPaths.summary,
      on(() => HttpResponse.json({ untriaged: reports.filter((report) => viewOf(report) === 'untriaged').length }, { headers: noStore })),
    ),
    http.get(
      '/admin/beta/reports',
      on((request) => {
        const view = triageViews.find((option) => option === new URL(request.url).searchParams.get('view'));
        if (view === undefined) {
          return fixtureResponse(triageInvalid);
        }
        const count = (option: TriageView) => reports.filter((report) => viewOf(report) === option).length;
        return HttpResponse.json(
          {
            counts: { untriaged: count('untriaged'), linked: count('linked'), dismissed: count('dismissed') },
            reports: reports.filter((report) => viewOf(report) === view).sort(newestFirst).map(listed),
          },
          { headers: noStore },
        );
      }),
    ),
    http.get(
      '/admin/beta/reports/:id',
      on((_request, params) => {
        const report = reports.find((entry) => entry.id === param(params, 'id'));
        return report === undefined ? fixtureResponse(triageNotFound) : HttpResponse.json({ report: openedOf(report) }, { headers: noStore });
      }),
    ),
    http.put(
      '/admin/beta/reports/:id/triage',
      on(async (request, params) => {
        const report = reports.find((entry) => entry.id === param(params, 'id'));
        const body: unknown = await request.json().catch(() => null);
        if (report === undefined) {
          return fixtureResponse(triageNotFound);
        }
        if (hasExactKeys(body, ['to', 'problemId']) && body['to'] === 'problem' && typeof body['problemId'] === 'string') {
          const problemId = body['problemId'];
          if (!problems.some((problem) => problem.id === problemId)) {
            return fixtureResponse(triageNotFound);
          }
          report.problemId = problemId;
          report.dismissed = false;
        } else if (hasExactKeys(body, ['to']) && (body['to'] === 'dismissed' || body['to'] === 'untriaged')) {
          report.problemId = null;
          report.dismissed = body['to'] === 'dismissed';
        } else {
          return fixtureResponse(triageInvalid);
        }
        return HttpResponse.json({ report: openedOf(report) }, { headers: noStore });
      }),
    ),
    http.get(
      bugPaths.problems,
      on(() =>
        HttpResponse.json(
          { problems: [...problems].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map(problemOf) },
          { headers: noStore },
        ),
      ),
    ),
    http.post(
      bugPaths.problems,
      on(async (request) => {
        const fields = readFields(await request.json().catch(() => null));
        if (fields === null) {
          return fixtureResponse(triageInvalid);
        }
        const number = problems.reduce((max, problem) => Math.max(max, Number(problem.reference.slice(2))), 0) + 1;
        const now = new Date().toISOString();
        const problem: StoredProblem = {
          ...fields,
          id: crypto.randomUUID(),
          reference: `P-${String(number).padStart(2, '0')}`,
          createdAt: now,
          updatedAt: now,
        };
        problems.push(problem);
        return HttpResponse.json({ problem: problemOf(problem) }, { status: 201, headers: noStore });
      }),
    ),
    http.get(
      '/admin/beta/problems/:id',
      on((_request, params) => {
        const problem = problems.find((entry) => entry.id === param(params, 'id'));
        if (problem === undefined) {
          return fixtureResponse(triageNotFound);
        }
        return HttpResponse.json(
          { problem: problemOf(problem), reports: reports.filter((report) => report.problemId === problem.id).sort(newestFirst).map(listed) },
          { headers: noStore },
        );
      }),
    ),
    http.put(
      '/admin/beta/problems/:id',
      on(async (request, params) => {
        const index = problems.findIndex((entry) => entry.id === param(params, 'id'));
        const fields = readFields(await request.json().catch(() => null));
        const problem = problems[index];
        if (problem === undefined) {
          return fixtureResponse(triageNotFound);
        }
        if (fields === null) {
          return fixtureResponse(triageInvalid);
        }
        const saved: StoredProblem = { ...problem, ...fields, updatedAt: new Date().toISOString() };
        problems[index] = saved;
        return HttpResponse.json({ problem: problemOf(saved) }, { headers: noStore });
      }),
    ),
  ];
}
