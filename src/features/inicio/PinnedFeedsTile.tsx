import { useId } from 'react';
import { Link } from 'react-router';

import { ErrorMessage } from '../../components/QueryStates';
import { Tile, TileEmptyState, TilePlaceholder, TileTitle } from '../../components/Tile';
import { usePinnedTabs } from '../comunidade/api/communityApi';
import type { CommunityTab } from '../comunidade/api/communityContract';
import { tabPath } from '../comunidade/comunidadePaths';
import { NewDot } from '../diarios/diaryParts';
import { usePinnedDiscussions } from '../discussoes/api/discussionsApi';
import { type Discussion, isDiscussionRefusal } from '../discussoes/api/discussionsContract';
import { discussionPath } from '../discussoes/discussoesPaths';
import { HomeIcon } from './homeIcons';

/**
 * «Feeds fixados» (docs/specs/home.md, «Tiles»): the member's pinned discussions, then their
 * pinned Comunidade tabs, each the most recently pinned first, as pill links with the area
 * («Discussões ·», «Comunidade ·»), the title and its place (the forum, the tab's group), and the
 * gold dot when it has news. An account Discussões does not open to (`forbidden`) has nothing
 * pinned there; Comunidade leaves out the tabs a reader may no longer view on its own.
 */
export function PinnedFeedsTile({ className }: { readonly className: string }) {
  const titleId = useId();
  const pinned = usePinnedDiscussions();
  const pinnedTabs = usePinnedTabs();
  const forbidden = pinned.isError && isDiscussionRefusal(pinned.error, 'forbidden');
  const discussions = forbidden ? [] : pinned.data;
  const tabs = pinnedTabs.data;
  const failed = (pinned.isError && !forbidden && !pinned.isFetching) || (pinnedTabs.isError && !pinnedTabs.isFetching);

  return (
    <Tile tone="deep-green" labelledBy={titleId} className={className}>
      <TileTitle id={titleId}>Feeds fixados</TileTitle>
      {failed ? (
        <ErrorMessage
          onRetry={() => {
            if (pinned.isError) {
              void pinned.refetch();
            }
            if (pinnedTabs.isError) {
              void pinnedTabs.refetch();
            }
          }}
        >
          Não foi possível carregar os feeds fixados.
        </ErrorMessage>
      ) : discussions === undefined || tabs === undefined ? (
        <>
          <p role="status" className="sr-only">
            Carregando os feeds fixados…
          </p>
          <div className="flex flex-col gap-2">
            <TilePlaceholder className="h-12" />
            <TilePlaceholder className="h-12" />
          </div>
        </>
      ) : discussions.length === 0 && tabs.length === 0 ? (
        <TileEmptyState
          icon={<HomeIcon name="feeds" />}
          title="Nenhum feed fixado."
          hint="Os feeds que você fixar em Discussões e Comunidade vão aparecer aqui."
        />
      ) : (
        <ul aria-labelledby={titleId} className="flex flex-col gap-2">
          {discussions.map((discussion) => (
            <li key={discussion.id}>
              <PinnedFeedLink discussion={discussion} />
            </li>
          ))}
          {tabs.map((tab) => (
            <li key={tab.id}>
              <PinnedTabLink tab={tab} />
            </li>
          ))}
        </ul>
      )}
    </Tile>
  );
}

function PinnedFeedLink({ discussion }: { readonly discussion: Discussion }) {
  return (
    <Link
      to={discussionPath(discussion.id)}
      className="flex min-h-12 items-center gap-2 rounded-full bg-plant-black/25 px-4.5 py-2.5 hover:bg-plant-black/40"
    >
      <span className="min-w-0 flex-1 truncate">
        <span className="text-sm text-off-white/80">Discussões · </span>
        <span className="font-semibold">{discussion.title}</span>
        <span className="text-sm text-off-white/80"> · {discussion.forum.name}</span>
      </span>
      {discussion.hasNew && <NewDot />}
    </Link>
  );
}

function PinnedTabLink({ tab }: { readonly tab: CommunityTab }) {
  return (
    <Link
      to={tabPath(tab.id)}
      className="flex min-h-12 items-center gap-2 rounded-full bg-plant-black/25 px-4.5 py-2.5 hover:bg-plant-black/40"
    >
      <span className="min-w-0 flex-1 truncate">
        <span className="text-sm text-off-white/80">Comunidade · </span>
        <span className="font-semibold">{tab.name}</span>
        <span className="text-sm text-off-white/80"> · {tab.group.name}</span>
      </span>
      {tab.hasNew && <NewDot />}
    </Link>
  );
}
