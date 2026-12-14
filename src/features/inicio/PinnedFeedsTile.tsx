import { useId } from 'react';
import { Link } from 'react-router';

import { ErrorMessage } from '../../components/QueryStates';
import { Tile, TileEmptyState, TilePlaceholder, TileTitle } from '../../components/Tile';
import { NewDot } from '../diarios/diaryParts';
import { usePinnedDiscussions } from '../discussoes/api/discussionsApi';
import { type Discussion, isDiscussionRefusal } from '../discussoes/api/discussionsContract';
import { discussionPath } from '../discussoes/discussoesPaths';
import { HomeIcon } from './homeIcons';

/**
 * «Feeds fixados» (docs/specs/home.md, «Tiles»): the member's pinned discussions as pill links,
 * each with its area («Discussões ·»), its title and its forum, and the gold dot when it has news.
 * Comunidade's pinned tabs join them when that area has a contract. An account Discussões does
 * not open to (`forbidden`) has nothing pinned there, so it reads the empty state.
 */
export function PinnedFeedsTile({ className }: { readonly className: string }) {
  const titleId = useId();
  const pinned = usePinnedDiscussions();
  const forbidden = pinned.isError && isDiscussionRefusal(pinned.error, 'forbidden');
  const discussions = forbidden ? [] : pinned.data;

  return (
    <Tile tone="deep-green" labelledBy={titleId} className={className}>
      <TileTitle id={titleId}>Feeds fixados</TileTitle>
      {pinned.isError && !forbidden && !pinned.isFetching ? (
        <ErrorMessage
          onRetry={() => {
            void pinned.refetch();
          }}
        >
          Não foi possível carregar os feeds fixados.
        </ErrorMessage>
      ) : discussions === undefined ? (
        <>
          <p role="status" className="sr-only">
            Carregando os feeds fixados…
          </p>
          <div className="flex flex-col gap-2">
            <TilePlaceholder className="h-12" />
            <TilePlaceholder className="h-12" />
          </div>
        </>
      ) : discussions.length === 0 ? (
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
