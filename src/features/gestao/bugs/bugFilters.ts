import type { ReportKind } from '../../beta/betaContract';
import { areaOfPage } from './bugFormat';
import type { Problem, ProblemLayer, TriagedReport } from './bugsContract';
import { problemLayers } from './bugsContract';

/** The report filters of «Bugs», in the address: `tipo`, `travou=1` and `area`. */
export interface ReportFilters {
  readonly kind: ReportKind | null;
  readonly blockedOnly: boolean;
  readonly area: string | null;
}

export const kindParams: Readonly<Record<ReportKind, string>> = { broken: 'quebrou', confusing: 'confuso', idea: 'ideia' };

export function readReportFilters(params: URLSearchParams): ReportFilters {
  const tipo = params.get('tipo');
  const kind = tipo === 'quebrou' ? 'broken' : tipo === 'confuso' ? 'confusing' : tipo === 'ideia' ? 'idea' : null;
  const area = params.get('area');
  return { kind, blockedOnly: params.get('travou') === '1', area: area === null || area === '' ? null : area };
}

export function filterReports(reports: readonly TriagedReport[], filters: ReportFilters): readonly TriagedReport[] {
  return reports.filter(
    (report) =>
      (filters.kind === null || report.kind === filters.kind) &&
      (!filters.blockedOnly || report.blocked === true) &&
      (filters.area === null || areaOfPage(report.page) === filters.area),
  );
}

/** The problem filters of «Problemas», in the address: `camada` and `area`. */
export interface ProblemFilters {
  readonly layer: ProblemLayer | null;
  readonly area: string | null;
}

export function readProblemFilters(params: URLSearchParams): ProblemFilters {
  const layer = problemLayers.find((option) => option === params.get('camada')) ?? null;
  const area = params.get('area');
  return { layer, area: area === null || area === '' ? null : area };
}

export function filterProblems(problems: readonly Problem[], filters: ProblemFilters): readonly Problem[] {
  return problems.filter((problem) => (filters.layer === null || problem.layer === filters.layer) && (filters.area === null || problem.area === filters.area));
}

/** The distinct values, sorted as pt-BR reads them, for a filter's options. */
export function distinctSorted(values: readonly string[]): readonly string[] {
  return [...new Set(values.filter((value) => value !== ''))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

/** `search` with `changes` applied: a `null` removes the parameter. */
export function withParams(search: string, changes: Readonly<Record<string, string | null>>): string {
  const params = new URLSearchParams(search);
  for (const [key, value] of Object.entries(changes)) {
    if (value === null) {
      params.delete(key);
    } else {
      params.set(key, value);
    }
  }
  const query = params.toString();
  return query === '' ? '' : `?${query}`;
}
