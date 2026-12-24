import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useEffect, useId } from 'react';

import { failedTitle, showErrorToast } from '../../components/errorToast';
import { Button } from '../../components/Button';
import { IconButton } from '../../components/IconButton';
import { Tile } from '../../components/Tile';
import { useToast } from '../../components/toastContext';
import { HttpError } from '../../lib/http';
import { BodyState, DiaryHeader } from '../diarios/diaryParts';
import { DiaryIcon } from '../diarios/diaryIcons';
import { communityApi, communityKeys, storeTab, useCommunityTab } from './api/communityApi';
import { type CommunityTab, communityFailureMessage, isCommunityRefusal } from './api/communityContract';
import { CommunityComposer } from './CommunityComposer';
import { CommunityFeed } from './CommunityFeed';
import { comunidadePath } from './comunidadePaths';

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
 * right columns; below `md` it is a screen of its own, with «‹ Comunidade» above the name.
 */
export function TabPanel({ tabId, standalone, className = '' }: TabPanelProps) {
  const titleId = useId();
  const tab = useCommunityTab(tabId);
  const header = (title: string, actions?: ReactNode) => (
    <DiaryHeader titleId={titleId} title={title} back={standalone ? backToList : undefined} actions={actions} />
  );

  return (
    <Tile tone="dark" labelledBy={titleId} className={`overflow-hidden ${className}`}>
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
              title="Esta aba não existe ou não está aberta para a sua conta."
              hint="Escolha outra aba na lista."
            />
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
  readonly header: (title: string, actions?: ReactNode) => ReactNode;
  readonly narrow: boolean;
}

function LoadedTab({ tab, header, narrow }: LoadedTabProps) {
  const queryClient = useQueryClient();
  const showToast = useToast();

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

  const actions = (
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

  return (
    <>
      {header(tab.name, actions)}
      {tab.description !== '' && <p className="-mt-1 text-sm wrap-anywhere text-green-gray">{tab.description}</p>}
      <CommunityFeed
        tab={tab}
        onArrived={() => {
          // Messages read as they arrive keep the tab read, so its gold dot stays off.
          read();
        }}
      />
      {tab.canPost ? (
        <CommunityComposer tab={tab} narrow={narrow} />
      ) : (
        <p className="flex-none rounded-[1.375rem] bg-plant-black/40 px-4.5 py-3 text-sm">Sua conta pode ler esta aba, mas ainda não escrever nela.</p>
      )}
    </>
  );
}
