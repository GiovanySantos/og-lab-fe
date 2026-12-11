import { type RefObject, useEffect, useId, useRef } from 'react';

import { Button } from '../../../components/Button';
import { ButtonLink } from '../../../components/ButtonLink';
import { Tile, TileTitle } from '../../../components/Tile';
import { readFailed, type useAccountsPage, type useRoles } from '../api/adminApi';
import type { AccountsPage, AdminAccount } from '../api/adminContract';
import { accountsHref, gestaoPaths } from '../gestaoPaths';
import { AccountList } from '../people/AccountList';
import { AccountSearch } from '../people/AccountSearch';
import { Pagination } from '../people/Pagination';
import { ReadFailure } from '../ReadFailure';

interface PeopleTileProps {
  readonly accounts: ReturnType<typeof useAccountsPage>;
  readonly roles: ReturnType<typeof useRoles>;
  readonly search: string | null;
  readonly page: number;
  readonly ownId: string;
  /** «Nova pessoa», kept for the screen, which returns focus to it. */
  readonly newPersonRef: RefObject<HTMLButtonElement | null>;
  readonly onCreate: () => void;
  readonly onOpen: (account: AdminAccount) => void;
  readonly className?: string;
}

function countText(page: AccountsPage, search: string | null): string {
  if (page.total === 0) {
    return search === null ? 'Nenhuma conta cadastrada.' : `Nenhuma conta encontrada para «${search}».`;
  }

  const count = `${String(page.total)} ${page.total === 1 ? 'conta' : 'contas'}`;
  return search === null ? `${count}.` : `${count} para «${search}».`;
}

/**
 * «Pessoas», the panel's large tile (seven columns, the whole height from `md`): «Nova pessoa»,
 * the search, the page's accounts (each row opens the person's record), the pages and «Ver
 * todas», which leads to the «Pessoas» screen with the same search. The search and the page live
 * in the panel's address (`/gestao?busca=…&pagina=…`). Like the screen, it waits for the roles
 * as well as the accounts, so a role set is never shown, or sent, from a list that has not
 * arrived. From `md` the rows scroll inside the tile.
 */
export function PeopleTile({ accounts, roles, search, page, ownId, newPersonRef, onCreate, onOpen, className = '' }: PeopleTileProps) {
  const titleId = useId();
  const pageLineId = useId();
  const shownPage = useRef(page);
  const data = accounts.data;
  const roleList = roles.data;
  const accountsFailed = readFailed(accounts);
  const rolesFailed = readFailed(roles);
  const ready = data !== undefined && roleList !== undefined;
  const loading = !accountsFailed && !rolesFailed && (!ready || accounts.isPlaceholderData);
  const pageCount = data === undefined ? 1 : Math.max(1, Math.ceil(data.total / data.pageSize));
  const headingRef = useRef<HTMLHeadingElement>(null);

  // «Anterior» or «Próxima» may go away on the new page, so focus moves to the tile's heading.
  useEffect(() => {
    if (shownPage.current !== page) {
      shownPage.current = page;
      headingRef.current?.focus();
    }
  }, [page]);

  const retry = () => {
    if (accountsFailed) {
      void accounts.refetch();
    }
    if (rolesFailed) {
      void roles.refetch();
    }
  };

  return (
    <Tile tone="deep-green" labelledBy={titleId} className={className}>
      <div className="flex min-h-11 flex-wrap items-center gap-2.5">
        <TileTitle id={titleId} titleRef={headingRef}>
          Pessoas
        </TileTitle>
        {/* Kept one button tall while the roles load, so nothing moves when it appears. */}
        <div className="ml-auto min-h-11.5">
          {roleList !== undefined && (
            <Button ref={newPersonRef} onClick={onCreate}>
              Nova pessoa
            </Button>
          )}
        </div>
      </div>
      <AccountSearch search={search} base={gestaoPaths.home} compact />
      <p role="status" className="text-sm text-green-gray">
        {loading ? 'Carregando contas…' : ready ? countText(data, search) : ''}
      </p>
      {(accountsFailed || rolesFailed) && (
        <ReadFailure
          key={accountsFailed ? accounts.errorUpdatedAt : roles.errorUpdatedAt}
          error={accountsFailed ? accounts.error : roles.error}
          message={accountsFailed ? 'Não foi possível carregar as contas.' : 'Não foi possível carregar os cargos.'}
          focusRef={headingRef}
          onRetry={retry}
        />
      )}
      <div className="flex min-h-0 flex-col md:flex-1 md:scroll-inside md:pr-1">
        {ready && data.accounts.length > 0 && <AccountList accounts={data.accounts} roles={roleList} ownId={ownId} onOpen={onOpen} />}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        {ready && pageCount > 1 ? (
          <Pagination base={gestaoPaths.home} search={search} page={page} pageCount={pageCount} lineId={pageLineId} />
        ) : (
          <span />
        )}
        <ButtonLink to={accountsHref(gestaoPaths.people, search)} variant="secondary" className="gap-1.5">
          Ver todas <span aria-hidden="true">›</span>
        </ButtonLink>
      </div>
    </Tile>
  );
}
