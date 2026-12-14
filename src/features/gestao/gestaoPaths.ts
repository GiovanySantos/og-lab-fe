/**
 * The staff area «Gestão» (Q7 (a)). Never a path under `/admin`, `/session` or `/academy`:
 * those go to the backend through the dev proxy and in production.
 */
export const gestaoPath = '/gestao';

/**
 * The panel (`/gestao`) and the full screens it leads to. «Cargos» and «Acesso às aulas ao
 * vivo» are the panel's dialogs since 2026-12-11; their old paths lead back to the panel.
 */
export const gestaoPaths = {
  home: gestaoPath,
  people: '/gestao/pessoas',
  reports: '/gestao/denuncias',
  courses: '/gestao/cursos',
} as const;

/** One course of «Cursos», open beside the list from `md`, a screen of its own below. */
export function adminCoursePath(courseId: string): string {
  return `${gestaoPaths.courses}/${encodeURIComponent(courseId)}`;
}

/** One reported message of «Denúncias», open beside the list from `md`, a screen of its own below. */
export function reportPath(messageId: string): string {
  return `${gestaoPaths.reports}/${encodeURIComponent(messageId)}`;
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
