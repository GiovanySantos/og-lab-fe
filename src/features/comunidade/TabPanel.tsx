import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';

import { failedTitle, showErrorToast } from '../../components/errorToast';
import { Button } from '../../components/Button';
import { ConversationBar } from '../../components/ConversationBar';
import { phoneComposerClasses, phoneFeedClasses, phoneScreenClasses } from '../../components/conversationScreen';
import { ButtonLink } from '../../components/ButtonLink';
import { IconButton } from '../../components/IconButton';
import { Tile } from '../../components/Tile';
import { useToast } from '../../components/toastContext';
import { HttpError } from '../../lib/http';
import { BodyState, DiaryHeader } from '../diarios/diaryParts';
import { DiaryIcon } from '../diarios/diaryIcons';
import { communityApi, communityKeys, storeTab, useCommunityTab } from './api/communityApi';
import { type CommunityTab, communityFailureMessage, isCommunityRefusal, type ManagedTab } from './api/communityContract';
import { CommunityComposer } from './CommunityComposer';
import { CommunityFeed } from './CommunityFeed';
import { comunidadePath } from './comunidadePaths';
import { ArchiveTabDialog, DeleteTabDialog, TabMenu } from './TabManagement';
import { useTabManagement, useUnarchive } from './useTabManagement';

interface TabPanelProps {
  /** The tab open; none from `md` while the list has none to open. */
  readonly tabId: string | undefined;
  /** Below `md` the tab is a screen of its own, with «Comunidade» to go back. */
  readonly standalone: boolean;
  readonly className?: string;
}

/** Below `md`, the link back to the tabs. */
const backToList = { to: comunidadePath, label: 'Comunidade' } as const;

/**
 * The open tab (docs/specs/community.md, «Screens»; version C, approved by the owner on
 * 2026-12-23): its name with no «#», «Fixar no início» beside it, its description, the feed, which
 * scrolls inside the tile, and the text box, always in view under it. From `md` it takes the seven
 * right columns; below `md` it holds the whole window (owner, 2026-12-28), «Voltar» beside the
 * name in its bar.
 */
export function TabPanel({ tabId, standalone, className = '' }: TabPanelProps) {
  const titleId = useId();
  const tab = useCommunityTab(tabId);
  // Below `md` the open tab holds the whole window, its description under its name in the bar.
  const header = (title: string, actions?: ReactNode, subtitle?: string) =>
    standalone ? (
      <ConversationBar titleId={titleId} title={title} back={backToList} subtitle={subtitle} actions={actions} />
    ) : (
      <DiaryHeader titleId={titleId} title={title} actions={actions} />
    );

  return (
    <Tile tone="dark" labelledBy={titleId} className={`overflow-hidden ${standalone ? phoneScreenClasses : ''} ${className}`}>
      {tabId === undefined ? (
        <>
          <h2 id={titleId} className="sr-only">
            Aba
          </h2>
          <BodyState icon={<DiaryIcon name="chat" />} title="Nenhuma aba aberta." hint="Escolha uma aba na lista." />
        </>
      ) : tab.isPending ? (
        <>
          {header('Carregando aba…')}
          <BodyState role="status" icon={<DiaryIcon name="chat" />} title="Carregando aba…" />
        </>
      ) : tab.isError ? (
        <>
          {header('Aba')}
          {isCommunityRefusal(tab.error, 'notFound') || (tab.error instanceof HttpError && tab.error.status === 400) ? (
            <BodyState
              role="alert"
              icon={<DiaryIcon name="alert" />}
              title="Essa aba não está mais disponível."
              hint="A equipe pode ter tirado a aba da Comunidade, ou ela não está aberta para a sua conta. As outras abas continuam na lista."
            >
              <ButtonLink variant="secondary" to={comunidadePath}>
                Voltar para a lista
              </ButtonLink>
            </BodyState>
          ) : (
            <BodyState
              role="alert"
              icon={<DiaryIcon name="alert" />}
              title="Não foi possível carregar a aba."
              hint="Tente de novo em alguns segundos."
            >
              <Button
                variant="secondary"
                onClick={() => {
                  void tab.refetch();
                }}
              >
                Tentar novamente
              </Button>
            </BodyState>
          )}
        </>
      ) : (
        <LoadedTab key={tab.data.id} tab={tab.data} header={header} narrow={standalone} />
      )}
    </Tile>
  );
}

interface LoadedTabProps {
  readonly tab: CommunityTab;
  readonly header: (title: string, actions?: ReactNode, subtitle?: string) => ReactNode;
  readonly narrow: boolean;
}

function LoadedTab({ tab, header, narrow }: LoadedTabProps) {
  const queryClient = useQueryClient();
  const showToast = useToast();
  const managed = useTabManagement()?.tabs.find((item) => item.id === tab.id);

  // Opening a tab reads it: its gold dot goes, here, in the list and in «Feeds fixados».
  const markRead = useMutation({
    mutationFn: () => communityApi.markRead(tab.id),
    onSuccess: () => {
      const current = queryClient.getQueryData<CommunityTab>(communityKeys.tab(tab.id)) ?? tab;
      storeTab(queryClient, { ...current, hasNew: false });
      void queryClient.invalidateQueries({ queryKey: communityKeys.pinned });
    },
  });
  const { mutate: read } = markRead;
  useEffect(() => {
    read();
  }, [read]);

  const pin = useMutation({
    mutationFn: (next: boolean) => communityApi.pin(tab.id, next),
    onSuccess: (updated, next) => {
      storeTab(queryClient, updated);
      void queryClient.invalidateQueries({ queryKey: communityKeys.pinned });
      showToast(next ? 'Aba fixada no seu início.' : 'Aba desafixada do seu início.');
    },
    onError: (error) => {
      showErrorToast({ title: failedTitle, detail: communityFailureMessage(error) });
    },
  });

  const pinButton = (
    <IconButton
      label="Fixar no início"
      icon={<DiaryIcon name="pin" />}
      pressed={tab.pinned}
      onClick={() => {
        if (!pin.isPending) {
          pin.mutate(!tab.pinned);
        }
      }}
    />
  );
  const actions =
    managed === undefined ? (
      pinButton
    ) : (
      <>
        {pinButton}
        <ManageTab tab={managed} />
      </>
    );

  return (
    <>
      {header(tab.name, actions, tab.description === '' ? undefined : tab.description)}
      {!narrow && tab.description !== '' && <p className="-mt-1 text-sm wrap-anywhere text-green-gray">{tab.description}</p>}
      <div className={narrow ? phoneFeedClasses : 'contents'}>
        <CommunityFeed
          tab={tab}
          onArrived={() => {
            // Messages read as they arrive keep the tab read, so its gold dot stays off.
            read();
          }}
        />
      </div>
      <div className={narrow ? phoneComposerClasses : 'contents'}>
        {managed?.archived === true ? (
          <ArchivedBanner tab={managed} />
        ) : tab.canPost ? (
          <CommunityComposer tab={tab} narrow={narrow} />
        ) : (
          <p className="flex-none rounded-[1.375rem] bg-plant-black/40 px-4.5 py-3 text-sm">Sua conta pode ler esta aba, mas ainda não escrever nela.</p>
        )}
      </div>
    </>
  );
}

/** The admins' «⋯» on an open tab, and the dialogs it opens (readings chosen 12 and 13). */
function ManageTab({ tab }: { readonly tab: ManagedTab }) {
  const [dialog, setDialog] = useState<'archive' | 'delete' | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const unarchive = useUnarchive(tab);
  const close = () => {
    setDialog(null);
  };

  return (
    <>
      <TabMenu
        tab={tab}
        buttonRef={buttonRef}
        onArchive={() => {
          setDialog('archive');
        }}
        onUnarchive={() => {
          if (!unarchive.isPending) {
            unarchive.mutate();
          }
        }}
        onDelete={() => {
          setDialog('delete');
        }}
      />
      {dialog === 'archive' && <ArchiveTabDialog tab={tab} onClose={close} returnFocusRef={buttonRef} />}
      {dialog === 'delete' && <DeleteTabDialog tab={tab} onClose={close} returnFocusRef={buttonRef} />}
    </>
  );
}

/** In place of the text box, on an archived tab: only admins see it and nobody writes (readings chosen 13). */
function ArchivedBanner({ tab }: { readonly tab: ManagedTab }) {
  const unarchive = useUnarchive(tab);

  return (
    <div className="flex flex-none flex-wrap items-center gap-3 rounded-[1.375rem] bg-plant-black/40 px-4.5 py-3 text-sm">
      <p className="min-w-0 flex-1">
        <strong>Aba arquivada.</strong> Só admins veem, e ninguém escreve aqui.
      </p>
      <Button
        variant="secondary"
        onClick={() => {
          if (!unarchive.isPending) {
            unarchive.mutate();
          }
        }}
      >
        Desarquivar
      </Button>
    </div>
  );
}
