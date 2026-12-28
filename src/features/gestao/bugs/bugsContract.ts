import { isContractError } from '../../../lib/httpErrors';
import { hasExactKeys } from '../../../lib/json';
import { type ReportContext, type ReportKind, parseReportBody, reportKinds } from '../../beta/betaContract';

/**
 * Beta v1's triage (`contracts/beta/v1/`, «Triage»): the admins' management of the reported
 * bugs in «Gestão» › «Bugs» (owner, 2026-12-28). A report is the symptom; a problem is the
 * cause. Nothing here writes to the tester.
 */
export class BugsContractError extends Error {
  constructor(what: string) {
    super(`The bug triage answered off its contract: ${what}.`);
    this.name = 'BugsContractError';
  }
}

export type TriageView = 'untriaged' | 'linked' | 'dismissed';
export const triageViews: readonly TriageView[] = ['untriaged', 'linked', 'dismissed'];

export type ProblemLayer = 'front' | 'backend' | 'database' | 'infra' | 'product' | 'text';
export type ProblemStatus = 'new' | 'investigating' | 'fixed' | 'released' | 'wont-fix';

export const layerLabels: Readonly<Record<ProblemLayer, string>> = {
  front: 'Front',
  backend: 'Backend',
  database: 'Banco de dados',
  infra: 'Infra',
  product: 'Produto',
  text: 'Texto',
};
export const problemLayers: readonly ProblemLayer[] = ['front', 'backend', 'database', 'infra', 'product', 'text'];

export const statusLabels: Readonly<Record<ProblemStatus, string>> = {
  new: 'Novo',
  investigating: 'Investigando',
  fixed: 'Corrigido',
  released: 'No ar',
  'wont-fix': 'Não vamos corrigir',
};
export const problemStatuses: readonly ProblemStatus[] = ['new', 'investigating', 'fixed', 'released', 'wont-fix'];

/** A problem as a report names it. */
export interface ProblemRef {
  readonly id: string;
  readonly reference: string;
  readonly title: string;
}

/** A report in a list: what the tester sent, and where the triage put it. */
export interface TriagedReport {
  readonly id: string;
  readonly reference: string;
  readonly createdAt: string;
  readonly kind: ReportKind;
  readonly blocked: boolean | null;
  readonly text: string;
  readonly page: string;
  readonly nickname: string | null;
  readonly withAccount: boolean;
  readonly hasImage: boolean;
  readonly problem: ProblemRef | null;
  readonly dismissed: boolean;
  /** The other reports with the same fingerprint. */
  readonly similarCount: number;
}

/** An opened report: the list's fields, what the app captured, the account and the suggestion. */
export interface OpenedReport extends TriagedReport {
  readonly fingerprint: string;
  readonly imageId: string | null;
  readonly context: ReportContext;
  readonly account: { readonly nickname: string; readonly roles: readonly string[]; readonly sessionStartedAt: string } | null;
  /** The problem of the most recent linked report with the same fingerprint. */
  readonly suggestion: ProblemRef | null;
}

export interface TriageList {
  readonly counts: Readonly<Record<TriageView, number>>;
  readonly reports: readonly TriagedReport[];
}

/** The seven fields an admin writes. */
export interface ProblemFields {
  readonly title: string;
  readonly layer: ProblemLayer;
  readonly area: string;
  readonly rootCause: string;
  readonly reach: string;
  readonly status: ProblemStatus;
  readonly pullRequests: string;
}

export interface Problem extends ProblemFields {
  readonly id: string;
  readonly reference: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly reportCount: number;
  /** Its reports whose tester could not go on. */
  readonly blockedCount: number;
  readonly lastReportAt: string | null;
}

export interface ProblemDetail {
  readonly problem: Problem;
  readonly reports: readonly TriagedReport[];
}

/** How a report is triaged: `PUT /admin/beta/reports/{id}/triage`'s body. */
export type ReportTriage = { readonly to: 'problem'; readonly problemId: string } | { readonly to: 'dismissed' } | { readonly to: 'untriaged' };

const reportKeys = [
  'id',
  'reference',
  'createdAt',
  'kind',
  'blocked',
  'text',
  'page',
  'nickname',
  'withAccount',
  'hasImage',
  'problem',
  'dismissed',
  'similarCount',
] as const;
const openedKeys = [...reportKeys, 'fingerprint', 'imageId', 'context', 'account', 'suggestion'] as const;
const problemKeys = [
  'id',
  'reference',
  'title',
  'layer',
  'area',
  'rootCause',
  'reach',
  'status',
  'pullRequests',
  'createdAt',
  'updatedAt',
  'reportCount',
  'blockedCount',
  'lastReportAt',
] as const;

function text(record: Readonly<Record<string, unknown>>, key: string): string {
  const value = record[key];
  if (typeof value !== 'string') {
    throw new BugsContractError(key);
  }
  return value;
}

function textOrNull(record: Readonly<Record<string, unknown>>, key: string): string | null {
  const value = record[key];
  return value === null ? null : text(record, key);
}

function count(record: Readonly<Record<string, unknown>>, key: string): number {
  const value = record[key];
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new BugsContractError(key);
  }
  return value;
}

function flag(record: Readonly<Record<string, unknown>>, key: string): boolean {
  const value = record[key];
  if (typeof value !== 'boolean') {
    throw new BugsContractError(key);
  }
  return value;
}

function listOf(record: Readonly<Record<string, unknown>>, key: string): readonly unknown[] {
  const value = record[key];
  if (!Array.isArray(value)) {
    throw new BugsContractError(key);
  }
  return value;
}

function parseProblemRef(value: unknown): ProblemRef | null {
  if (value === null) {
    return null;
  }
  if (!hasExactKeys(value, ['id', 'reference', 'title'])) {
    throw new BugsContractError('problem');
  }
  return { id: text(value, 'id'), reference: text(value, 'reference'), title: text(value, 'title') };
}

function reportFields(value: Readonly<Record<string, unknown>>): TriagedReport {
  const kind = reportKinds.find((option) => option.value === value['kind'])?.value;
  const blocked = value['blocked'];
  if (kind === undefined) {
    throw new BugsContractError('kind');
  }
  if (typeof blocked !== 'boolean' && blocked !== null) {
    throw new BugsContractError('blocked');
  }
  return {
    id: text(value, 'id'),
    reference: text(value, 'reference'),
    createdAt: text(value, 'createdAt'),
    kind,
    blocked,
    text: text(value, 'text'),
    page: text(value, 'page'),
    nickname: textOrNull(value, 'nickname'),
    withAccount: flag(value, 'withAccount'),
    hasImage: flag(value, 'hasImage'),
    problem: parseProblemRef(value['problem']),
    dismissed: flag(value, 'dismissed'),
    similarCount: count(value, 'similarCount'),
  };
}

function parseReport(value: unknown): TriagedReport {
  if (!hasExactKeys(value, reportKeys)) {
    throw new BugsContractError('report');
  }
  return reportFields(value);
}

function parseAccount(value: unknown): OpenedReport['account'] {
  if (value === null) {
    return null;
  }
  if (!hasExactKeys(value, ['nickname', 'roles', 'sessionStartedAt'])) {
    throw new BugsContractError('account');
  }
  const roles = listOf(value, 'roles').map((role) => {
    if (typeof role !== 'string') {
      throw new BugsContractError('roles');
    }
    return role;
  });
  return { nickname: text(value, 'nickname'), roles, sessionStartedAt: text(value, 'sessionStartedAt') };
}

function parseOpenedReport(value: unknown): OpenedReport {
  if (!hasExactKeys(value, openedKeys)) {
    throw new BugsContractError('report');
  }
  // The context is the report's own, as the app sent it: the outbox's reader checks its shape.
  const sent = parseReportBody({
    clientId: '',
    kind: value['kind'],
    blocked: value['blocked'],
    text: '',
    imageId: null,
    page: '',
    context: value['context'],
  });
  if (sent === null) {
    throw new BugsContractError('context');
  }
  return {
    ...reportFields(value),
    fingerprint: text(value, 'fingerprint'),
    imageId: textOrNull(value, 'imageId'),
    context: sent.context,
    account: parseAccount(value['account']),
    suggestion: parseProblemRef(value['suggestion']),
  };
}

function parseProblem(value: unknown): Problem {
  if (!hasExactKeys(value, problemKeys)) {
    throw new BugsContractError('problem');
  }
  const layer = problemLayers.find((option) => option === value['layer']);
  const status = problemStatuses.find((option) => option === value['status']);
  if (layer === undefined || status === undefined) {
    throw new BugsContractError('problem');
  }
  return {
    id: text(value, 'id'),
    reference: text(value, 'reference'),
    title: text(value, 'title'),
    layer,
    area: text(value, 'area'),
    rootCause: text(value, 'rootCause'),
    reach: text(value, 'reach'),
    status,
    pullRequests: text(value, 'pullRequests'),
    createdAt: text(value, 'createdAt'),
    updatedAt: text(value, 'updatedAt'),
    reportCount: count(value, 'reportCount'),
    blockedCount: count(value, 'blockedCount'),
    lastReportAt: textOrNull(value, 'lastReportAt'),
  };
}

/** `triage-summary.default.json`: the untriaged reports. */
export function parseTriageSummary(data: unknown): number {
  if (!hasExactKeys(data, ['untriaged'])) {
    throw new BugsContractError('summary');
  }
  return count(data, 'untriaged');
}

/** `triage-reports.*.json`: each view's count and the asked view's reports. */
export function parseTriageList(data: unknown): TriageList {
  if (!hasExactKeys(data, ['counts', 'reports']) || !hasExactKeys(data['counts'], triageViews)) {
    throw new BugsContractError('reports');
  }
  const counts = data['counts'];
  return {
    counts: { untriaged: count(counts, 'untriaged'), linked: count(counts, 'linked'), dismissed: count(counts, 'dismissed') },
    reports: listOf(data, 'reports').map(parseReport),
  };
}

/** `triage-report.*.json`: an opened report, as read or as just triaged. */
export function parseOpenedReportBody(data: unknown): OpenedReport {
  if (!hasExactKeys(data, ['report'])) {
    throw new BugsContractError('report');
  }
  return parseOpenedReport(data['report']);
}

/** `triage-problems.*.json`. */
export function parseProblems(data: unknown): readonly Problem[] {
  if (!hasExactKeys(data, ['problems'])) {
    throw new BugsContractError('problems');
  }
  return listOf(data, 'problems').map(parseProblem);
}

/** `triage-problem.default.json`: a problem and its reports. */
export function parseProblemDetail(data: unknown): ProblemDetail {
  if (!hasExactKeys(data, ['problem', 'reports'])) {
    throw new BugsContractError('problem');
  }
  return { problem: parseProblem(data['problem']), reports: listOf(data, 'reports').map(parseReport) };
}

/** `triage-problem.created.json`, `triage-problem.saved.json`. */
export function parseProblemBody(data: unknown): Problem {
  if (!hasExactKeys(data, ['problem'])) {
    throw new BugsContractError('problem');
  }
  return parseProblem(data['problem']);
}

/** The contract's refusals the screens tell apart, by status and exact text. */
export const bugRefusals = {
  forbidden: { status: 403, error: 'You do not have access to the bug triage.' },
  notFound: { status: 404, error: 'The report or problem was not found.' },
  invalidInput: { status: 400, error: 'The request is invalid.' },
} as const;

export type BugRefusal = keyof typeof bugRefusals;

export function isBugRefusal(error: unknown, refusal: BugRefusal): boolean {
  const { status, error: message } = bugRefusals[refusal];
  return isContractError(error, status, message);
}

/** A problem's limits, in code points after NFC and trimming. */
export const problemLimits = { title: 120, area: 60, rootCause: 2000, reach: 2000, pullRequests: 500 } as const;

/** Code points after NFC and trimming, as the backend counts them. */
export function problemTextLength(value: string): number {
  return Array.from(value.normalize('NFC').trim()).length;
}

const kindLabels: Readonly<Record<ReportKind, string>> = { broken: 'Algo quebrou', confusing: 'Fiquei confuso', idea: 'Tenho uma ideia' };

/** The tab's own words for the kind («Algo quebrou»). */
export function kindLabel(kind: ReportKind): string {
  return kindLabels[kind];
}

/** «travou», «continuou», or nothing when the tester did not say. */
export function blockedLabel(blocked: boolean | null): string | null {
  return blocked === null ? null : blocked ? 'travou' : 'continuou';
}

/** «Abertos» (new or investigating), «Corrigidos» (fixed or released) and «Não vamos corrigir». */
export type ProblemGroup = 'open' | 'fixed' | 'wont-fix';

export function problemGroup(status: ProblemStatus): ProblemGroup {
  return status === 'new' || status === 'investigating' ? 'open' : status === 'wont-fix' ? 'wont-fix' : 'fixed';
}
