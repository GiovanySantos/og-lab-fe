import { useEffect, useId, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';

import { Button } from '../../../components/Button';
import { useLiveText } from '../../../components/useLiveText';
import { useSession } from '../../auth/useSession';
import { readFailed, useAccountsPage, useRoles } from '../api/adminApi';
import type { AccountsPage } from '../api/adminContract';
import { GestaoHeader } from '../GestaoHeader';
import { readPage, readSearch } from '../inputRules';
import { ReadFailure } from '../ReadFailure';
import { AccountSearch } from './AccountSearch';
import { AccountsTable } from './AccountsTable';
import { Pagination } from './Pagination';
import { type PeopleDialog, PeopleDialogs } from './PeopleDialogs';

function countText(page: AccountsPage, search: string | null): string {
  if (page.total === 0) {
    return search === null ? 'Nenhuma conta cadastrada.' : `Nenhuma conta encontrada para «${search}».`;
  }

  const count = `${String(page.total)} ${page.total === 1 ? 'conta' : 'contas'}`;
  return search === null ? `${count}.` : `${count} para «${search}».`;
}

/**
 * `/gestao/pessoas` (spec «Screens»): search, the accounts table, its pages, «Nova pessoa» and
 * each row's actions. The search and the page live in the address (`?busca=`, `?pagina=`).
 * The table, its actions and «Nova pessoa» wait for the roles as well as the accounts, so a
 * role set is never shown, or sent, from a list of roles that has not arrived.
 */
export function PeoplePage() {
  const { state } = useSession();
  const [params] = useSearchParams();
  const search = readSearch(params.get('busca'));
  const page = readPage(params.get('pagina'));
  const accounts = useAccountsPage(search, page);
  const roles = useRoles();
  const [dialog, setDialog] = useState<PeopleDialog | null>(null);
  const actionStatus = useLiveText();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const pageLineId = useId();
  const shownPage = useRef(page);

  // «Anterior» or «Próxima» may go away on the new page, so focus moves to the list's heading.
  useEffect(() => {
    if (shownPage.current !== page) {
      shownPage.current = page;
      headingRef.current?.focus();
    }
  }, [page]);

  const ownId = state.status === 'signedIn' ? state.user.id : '';
  const data = accounts.data;
  const roleList = roles.data;
  const accountsFailed = readFailed(accounts);
  const rolesFailed = readFailed(roles);
  const ready = data !== undefined && roleList !== undefined;
  // The previous page stays on screen while another loads; the status line says so.
  const loading = !accountsFailed && !rolesFailed && (!ready || accounts.isPlaceholderData);
  const pageCount = data === undefined ? 1 : Math.max(1, Math.ceil(data.total / data.pageSize));
  const paged = ready && pageCount > 1;

  const open = (next: PeopleDialog) => {
    actionStatus.clear();
    setDialog(next);
  };
  const retry = () => {
    if (accountsFailed) {
      void accounts.refetch();
    }
    if (rolesFailed) {
      void roles.refetch();
    }
  };

  return (
    <>
      <title>Pessoas · Gestão · OGLAB</title>
      <GestaoHeader title="Pessoas" subtitle="As contas que entram na Academia OG." />
      {/*
        One row from lg, where «Nova pessoa» sits level with the search field (its label takes
        2rem); below lg the button always takes its own line, so no offset is left over.
      */}
      <div className="mt-8 flex flex-wrap items-start justify-between gap-x-8 gap-y-4 lg:flex-nowrap">
        <div className="min-w-0 grow basis-full lg:basis-96">
          <AccountSearch search={search} />
        </div>
        {/* Kept one button tall while the roles load, so nothing moves when it appears. */}
        <div className="min-h-11.5 shrink-0 lg:mt-8">
          {roleList !== undefined && (
            <Button
              onClick={() => {
                open({ kind: 'create' });
              }}
            >
              Nova pessoa
            </Button>
          )}
        </div>
      </div>
      <h2
        ref={headingRef}
        tabIndex={-1}
        aria-describedby={paged ? pageLineId : undefined}
        className="mt-10 text-section font-semibold"
      >
        Contas
      </h2>
      {/* Present from the first render, so a confirmed action is announced. */}
      <p role="status" className="mt-2 empty:sr-only">
        {actionStatus.text}
      </p>
      <p role="status" className="mt-2 text-green-gray empty:sr-only">
        {loading ? 'Carregando contas…' : ready ? countText(data, search) : ''}
      </p>
      {(accountsFailed || rolesFailed) && (
        <div className="mt-4">
          <ReadFailure
            key={accountsFailed ? accounts.errorUpdatedAt : roles.errorUpdatedAt}
            error={accountsFailed ? accounts.error : roles.error}
            message={accountsFailed ? 'Não foi possível carregar as contas.' : 'Não foi possível carregar os cargos.'}
            focusRef={headingRef}
            onRetry={retry}
          />
        </div>
      )}
      {ready && data.accounts.length > 0 && (
        <AccountsTable
          accounts={data.accounts}
          roles={roleList}
          ownId={ownId}
          onAction={(kind, account) => {
            open({ kind, account });
          }}
        />
      )}
      {paged && <Pagination search={search} page={page} pageCount={pageCount} lineId={pageLineId} />}
      {dialog !== null && roleList !== undefined && (
        <PeopleDialogs
          dialog={dialog}
          roles={roleList}
          ownId={ownId}
          refetchAccount={async (id) => (await accounts.refetch()).data?.accounts.find((account) => account.id === id)}
          onOpen={setDialog}
          onDone={(status) => {
            setDialog(null);
            actionStatus.announceLater(status);
          }}
          onClose={() => {
            setDialog(null);
          }}
        />
      )}
    </>
  );
}
