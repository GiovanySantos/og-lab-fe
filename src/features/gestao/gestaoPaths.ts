/**
 * The staff area «Gestão» (Q7 (a)). Never a path under `/admin`, `/session` or `/academy`:
 * those go to the backend through the dev proxy and in production.
 */
export const gestaoPath = '/gestao';

export const gestaoPaths = {
  people: '/gestao/pessoas',
  roles: '/gestao/cargos',
  liveClasses: '/gestao/aulas-ao-vivo',
} as const;
