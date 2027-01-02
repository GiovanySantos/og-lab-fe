import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router';

import { PageTitle } from '../../components/PageTitle';
import { ToastProvider } from '../../components/Toast';
import { useToast } from '../../components/toastContext';
import { useSession } from '../auth/useSession';
import { useMediaSpace } from '../media/api/mediaApi';
import { useAccountsPage, useAdminLiveClasses, useAdminMe, useRoles } from './api/adminApi';
import type { AdminRole } from './api/adminContract';
import { AcademiaTile } from './home/AcademiaTile';
import { BugsTile } from './home/BugsTile';
import { LiveClassesTile } from './home/LiveClassesTile';
import { MediaSpaceDialog } from './home/MediaSpaceDialog';
import { MediaSpaceTile } from './home/MediaSpaceTile';
import { PeopleTile } from './home/PeopleTile';
import { ReportsTile } from './home/ReportsTile';
import { RolesTile } from './home/RolesTile';
import { readPage, readSearch } from './inputRules';
import { LiveAccessDialog } from './liveAccess/LiveAccessDialog';
import { type PeopleDialog, PeopleDialogs } from './people/PeopleDialogs';
import { ReportDialog } from './reports/ReportDialog';
import { reportKeys, useReports } from './reports/reportsApi';
import { type ReportEntry, reportId } from './reports/reportsContract';
import { RoleDialog } from './roles/RoleDialog';

/** The one dialog the panel has open, if any (M1 to M9; the confirmations open over their own dialog). */
type PanelDialog =
  | PeopleDialog
  | { readonly kind: 'role'; readonly role: AdminRole | undefined }
  | { readonly kind: 'liveAccess' }
  | { readonly kind: 'mediaSpace' }
  | { readonly kind: 'report'; readonly entry: ReportEntry };

/**
 * `/gestao`, the panel (owner, 2026-12-11, proposal P1 «Painel com resumo»): a 12-column mosaic
 * with no visible title (the h1 «Gestão» is for screen readers). On the left «Pessoas» (seven
 * columns) over «Imagens e vídeos» (four) and «Bugs» (three, 2026-12-28); on the right, top to bottom, «Denúncias», «Cargos», «Aulas
 * ao vivo» and «Academia» (2027-01-02), the way to «Gestão › Academia». From `md` the grid is exactly the height left under the banner, level with the side
 * menu, and the page never scrolls: the people's rows and the classes scroll inside their
 * tiles. On a phone the tiles stack, «Denúncias» first. Every action opens a dialog over the
 * panel, and its result is a toast, which covers nothing and moves nothing.
 */
export function GestaoHomePage() {
  return (
    <ToastProvider>
      <GestaoHome />
    </ToastProvider>
  );
}

function GestaoHome() {
  const { state } = useSession();
  const [params] = useSearchParams();
  const queryClient = useQueryClient();
  const showToast = useToast();
  const search = readSearch(params.get('busca'));
  const page = readPage(params.get('pagina'));
  const accounts = useAccountsPage(search, page);
  const roles = useRoles();
  const liveClasses = useAdminLiveClasses();
  // Until it answers, or if it fails, «Pessoa» offers only what every admin may do.
  const me = useAdminMe();
  const reports = useReports();
  const mediaSpace = useMediaSpace();
  const [dialog, setDialog] = useState<PanelDialog | null>(null);
  const newPersonRef = useRef<HTMLButtonElement>(null);
  const newRoleRef = useRef<HTMLButtonElement>(null);
  const ownId = state.status === 'signedIn' ? state.user.id : '';

  const close = () => {
    setDialog(null);
  };
  const done = (status: string) => {
    setDialog(null);
    showToast(status);
  };
  const resolved = (id: string, message: string) => {
    queryClient.setQueryData<readonly ReportEntry[]>(reportKeys.list, (entries) => entries?.filter((entry) => reportId(entry) !== id));
    void queryClient.invalidateQueries({ queryKey: reportKeys.list });
    done(message);
  };

  return (
    <>
      <title>Gestão · OGLAB</title>
      <PageTitle className="sr-only">Gestão</PageTitle>
      <div className="mt-6 flex flex-col gap-2.5 md:mt-0 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-[minmax(0,auto)_minmax(0,auto)_minmax(0,1fr)_minmax(0,auto)]">
        <PeopleTile
          accounts={accounts}
          roles={roles}
          search={search}
          page={page}
          ownId={ownId}
          newPersonRef={newPersonRef}
          onCreate={() => {
            setDialog({ kind: 'create' });
          }}
          onOpen={(account) => {
            setDialog({ kind: 'person', account });
          }}
          className={`md:col-span-7 md:col-start-1 md:row-span-3 md:row-start-1 ${tileFit}`}
        />
        <ReportsTile
          reports={reports}
          onOpen={(entry) => {
            setDialog({ kind: 'report', entry });
          }}
          className={`order-first md:order-none md:col-span-5 md:col-start-8 md:row-start-1 ${tileFit}`}
        />
        <RolesTile
          roles={roles}
          newRoleRef={newRoleRef}
          onCreate={() => {
            setDialog({ kind: 'role', role: undefined });
          }}
          onOpen={(role) => {
            setDialog({ kind: 'role', role });
          }}
          className={`md:col-span-5 md:col-start-8 md:row-start-2 ${tileFit}`}
        />
        <LiveClassesTile
          liveClasses={liveClasses}
          roles={roles}
          onEdit={() => {
            setDialog({ kind: 'liveAccess' });
          }}
          className={`md:col-span-5 md:col-start-8 md:row-start-3 ${tileFit}`}
        />
        <AcademiaTile className={`md:col-span-5 md:col-start-8 md:row-start-4 ${tileFit}`} />
        <MediaSpaceTile
          space={mediaSpace}
          onReview={() => {
            setDialog({ kind: 'mediaSpace' });
          }}
          className={`md:col-span-4 md:col-start-1 md:row-start-4 ${tileFit}`}
        />
        <BugsTile className={`md:col-span-3 md:col-start-5 md:row-start-4 ${tileFit}`} />
      </div>
      {(dialog?.kind === 'create' || dialog?.kind === 'person') && roles.data !== undefined && (
        <PeopleDialogs
          dialog={dialog}
          roles={roles.data}
          liveClasses={liveClasses.data}
          ownId={ownId}
          superadmin={me.data?.isSuperadmin === true}
          refetchAccount={async (id) => (await accounts.refetch()).data?.accounts.find((account) => account.id === id)}
          onDone={done}
          onClose={close}
        />
      )}
      {dialog?.kind === 'role' && (
        <RoleDialog
          role={dialog.role}
          liveClasses={liveClasses.data}
          deletedFocusRef={newRoleRef}
          onDone={done}
          onCancel={close}
          onEditAccess={() => {
            setDialog({ kind: 'liveAccess' });
          }}
        />
      )}
      {dialog?.kind === 'liveAccess' && liveClasses.data !== undefined && roles.data !== undefined && (
        <LiveAccessDialog
          liveClasses={liveClasses.data}
          roles={roles.data}
          refetchClasses={async () => (await liveClasses.refetch()).data}
          onDone={done}
          onCancel={close}
        />
      )}
      {dialog?.kind === 'mediaSpace' && mediaSpace.data !== undefined && (
        <MediaSpaceDialog space={mediaSpace.data} onDone={done} onCancel={close} />
      )}
      {dialog?.kind === 'report' && (
        <ReportDialog
          key={reportId(dialog.entry)}
          entry={dialog.entry}
          onResolved={resolved}
          onGone={() => {
            void queryClient.invalidateQueries({ queryKey: reportKeys.list });
          }}
          onClose={close}
        />
      )}
    </>
  );
}

// From `md` a tile is never taller than its share of the window: what does not fit scrolls inside it.
const tileFit = 'md:min-h-0 md:scroll-inside';
