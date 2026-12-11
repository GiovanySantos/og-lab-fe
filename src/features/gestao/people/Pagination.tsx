import { ButtonLink } from '../../../components/ButtonLink';
import { accountsHref } from '../gestaoPaths';

interface PaginationProps {
  /** The screen the pages belong to: the panel (`/gestao`) or «Pessoas». */
  readonly base: string;
  readonly search: string | null;
  readonly page: number;
  readonly pageCount: number;
  /** The id of «Página X de Y», which also describes the list's heading. */
  readonly lineId: string;
  readonly className?: string;
}

/**
 * «Página X de Y», with «Anterior» and «Próxima» only where there is a page to go to
 * (`?pagina=`). The screen renders it only when there is more than one page.
 */
export function Pagination({ base, search, page, pageCount, lineId, className = '' }: PaginationProps) {
  return (
    <nav aria-label="Páginas de contas" className={`flex flex-wrap items-center gap-x-4 gap-y-2 ${className}`}>
      <p id={lineId}>
        Página {page} de {pageCount}
      </p>
      {page > 1 && (
        <ButtonLink to={accountsHref(base, search, page - 1)} variant="secondary">
          Anterior
        </ButtonLink>
      )}
      {page < pageCount && (
        <ButtonLink to={accountsHref(base, search, page + 1)} variant="secondary">
          Próxima
        </ButtonLink>
      )}
    </nav>
  );
}
