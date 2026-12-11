import { ButtonLink } from '../../../components/ButtonLink';
import { gestaoPaths } from '../gestaoPaths';

interface PaginationProps {
  readonly search: string | null;
  readonly page: number;
  readonly pageCount: number;
  /** The id of «Página X de Y», which also describes the list's heading. */
  readonly lineId: string;
}

function pageHref(search: string | null, page: number): string {
  const params = new URLSearchParams();

  if (search !== null) {
    params.set('busca', search);
  }
  if (page > 1) {
    params.set('pagina', String(page));
  }

  const query = params.toString();
  return query === '' ? gestaoPaths.people : `${gestaoPaths.people}?${query}`;
}

/**
 * «Página X de Y», with «Anterior» and «Próxima» only where there is a page to go to
 * (`?pagina=`). The page renders it only when there is more than one page.
 */
export function Pagination({ search, page, pageCount, lineId }: PaginationProps) {
  return (
    <nav aria-label="Páginas de contas" className="mt-6 short:mt-3 flex flex-wrap items-center gap-4">
      <p id={lineId}>
        Página {page} de {pageCount}
      </p>
      {page > 1 && (
        <ButtonLink to={pageHref(search, page - 1)} variant="secondary">
          Anterior
        </ButtonLink>
      )}
      {page < pageCount && (
        <ButtonLink to={pageHref(search, page + 1)} variant="secondary">
          Próxima
        </ButtonLink>
      )}
    </nav>
  );
}
