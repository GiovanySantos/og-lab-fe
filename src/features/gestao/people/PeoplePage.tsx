import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';

import { Button } from '../../../components/Button';
import { useSession } from '../../auth/useSession';
import { useAccountsPage, useRoles } from '../api/adminApi';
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
    return search === null ? 'Nenhuma conta cadastrada.' : `Nenhuma pessoa encontrada para «${search}».`;
  }

  const count = `${String(page.total)} ${page.total === 1 ? 'conta' : 'contas'}`;
  return search === null ? `${count}.` : `${count} para «${search}».`;
}

/**
 * `/gestao/pessoas` (spec «Screens»): search, the accounts table, its pages, «Nova pessoa» and
 * each row's actions. The search and the page live in the address (`?busca=`, `?pagina=`).
 */
export function PeoplePage() {
  const { state } = useSession();
  const [params] = useSearchParams();
  const search = readSearch(params.get('busca'));
  const page = readPage(params.get('pagina'));
  const accounts = useAccountsPage(search, page);
  const roles = useRoles();
  const [dialog, setDialog] = useState<PeopleDialog | null>(null);
  const [actionStatus, setActionStatus] = useState('');
  const headingRef = useRef<HTMLHeadingElement>(null);
  const shownPage = useRef(page);

  // «Anterior» or «Próxima» may go away on the new page, so focus moves to the list's heading.
  useEffect(() => {
    if (shownPage.current !== page) {
      shownPage.current = page;
      headingRef.current?.focus();
    }
  }, [page]);

  const data = accounts.data;
  const pageCount = data === undefined ? 1 : Math.max(1, Math.ceil(data.total / data.pageSize));

  return (
    <>
      <title>Pessoas · Gestão · OGLAB</title>
      <GestaoHeader title="Pessoas" subtitle="As contas que entram na Academia OG." />
      <div className="mt-8 flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div className="min-w-0 grow basis-96">
          <AccountSearch search={search} />
        </div>
        <Button
          className="mt-8"
          onClick={() => {
            setActionStatus('');
            setDialog({ kind: 'create' });
          }}
        >
          Nova pessoa
        </Button>
      </div>
      <h2 ref={headingRef} tabIndex={-1} className="mt-10 text-section font-bold">
        Contas
      </h2>
      {/* Present from the first render, so a confirmed action is announced. */}
      <p role="status" className="mt-2 empty:sr-only">
        {actionStatus}
      </p>
      {roles.isError && (
        <div className="mt-4">
          <ReadFailure error={roles.error} message="Não foi possível carregar os cargos." onRetry={() => void roles.refetch()} />
        </div>
      )}
      <p role="status" className="mt-2 text-green-gray">
        {/* The previous page stays on screen while another loads; the line says so. */}
        {accounts.isPending || accounts.isPlaceholderData
          ? 'Carregando pessoas…'
          : data === undefined
            ? ''
            : countText(data, search)}
      </p>
      {accounts.isError && data === undefined && (
        <div className="mt-4">
          <ReadFailure
            error={accounts.error}
            message="Não foi possível carregar as pessoas."
            onRetry={() => void accounts.refetch()}
          />
        </div>
      )}
      {data !== undefined && data.accounts.length > 0 && (
        <AccountsTable
          accounts={data.accounts}
          roles={roles.data ?? []}
          ownId={state.status === 'signedIn' ? state.user.id : ''}
          onAction={(kind, account) => {
            setActionStatus('');
            setDialog({ kind, account });
          }}
        />
      )}
      {data !== undefined && data.total > 0 && <Pagination search={search} page={page} pageCount={pageCount} />}
      {dialog !== null && (
        <PeopleDialogs
          dialog={dialog}
          roles={roles.data ?? []}
          refetchAccount={async (id) => (await accounts.refetch()).data?.accounts.find((account) => account.id === id)}
          onOpen={setDialog}
          onDone={(status) => {
            setDialog(null);
            setActionStatus(status);
          }}
          onClose={() => {
            setDialog(null);
          }}
        />
      )}
    </>
  );
}
