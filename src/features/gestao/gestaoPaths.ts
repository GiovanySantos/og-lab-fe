/**
 * The staff area «Gestão» (Q7 (a)). Never a path under `/admin`, `/session` or `/academy`:
 * those go to the backend through the dev proxy and in production.
 */
export const gestaoPath = '/gestao';

/**
 * The panel (`/gestao`) and the full screens it leads to («Bugs» since 2026-12-28). «Cargos» and «Acesso às aulas ao
 * vivo» are the panel's dialogs since 2026-12-11; their old paths lead back to the panel.
 */
export const gestaoPaths = {
  home: gestaoPath,
  people: '/gestao/pessoas',
  reports: '/gestao/denuncias',
  bugs: '/gestao/bugs',
  problems: '/gestao/bugs/problemas',
} as const;

/** One reported message of «Denúncias», open beside the list from `md`, a screen of its own below. */
export function reportPath(messageId: string): string {
  return `${gestaoPaths.reports}/${encodeURIComponent(messageId)}`;
}

/** «Bugs»' three views of the reports, in the address as `?vista=`; «Sem problema» has none. */
export type BugView = 'untriaged' | 'linked' | 'dismissed';

const bugViewParams: Readonly<Record<BugView, string | null>> = { untriaged: null, linked: 'ligados', dismissed: 'descartados' };

/** The view `?vista=` names; anything else is «Sem problema». */
export function readBugView(value: string | null): BugView {
  return value === 'ligados' ? 'linked' : value === 'descartados' ? 'dismissed' : 'untriaged';
}

function withView(path: string, view: BugView): string {
  const param = bugViewParams[view];
  return param === null ? path : `${path}?vista=${param}`;
}

/** A view of «Bugs»' reports. */
export function bugViewPath(view: BugView): string {
  return withView(gestaoPaths.bugs, view);
}

/** One report of «Bugs», open beside its view's list from `md`, a screen of its own below. */
export function bugReportPath(reportId: string, view: BugView): string {
  return withView(`${gestaoPaths.bugs}/relatos/${encodeURIComponent(reportId)}`, view);
}

/** One problem of «Bugs» › «Problemas». */
export function problemPath(problemId: string): string {
  return `${gestaoPaths.problems}/${encodeURIComponent(problemId)}`;
}

/**
 * A list of accounts at `base` (the panel or «Pessoas»), with its search and page in the address
 * (`?busca=`, `?pagina=`), so Back and Forward keep them; page 1 has no `pagina`.
 */
export function accountsHref(base: string, search: string | null, page = 1): string {
  const params = new URLSearchParams();

  if (search !== null) {
    params.set('busca', search);
  }
  if (page > 1) {
    params.set('pagina', String(page));
  }

  const query = params.toString();
  return query === '' ? base : `${base}?${query}`;
}
