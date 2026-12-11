import { useId } from 'react';

import { PageTitle } from '../../components/PageTitle';
import { Tile, TileEmptyState, TileTitle } from '../../components/Tile';
import { GreetingTile } from './GreetingTile';
import { HomeIcon } from './homeIcons';
import { NoticesTile } from './NoticesTile';

interface HomePageProps {
  /** Admins also get «Novo aviso», the notice edits and «Editar regras»; og-lab-be decides anyway. */
  readonly isAdmin: boolean;
}

/**
 * «Início» in mosaic (docs/specs/home.md): the greeting with the community rules, the pinned
 * feeds, the notice board and the pinned diary. On a phone the tiles stack in that order and the
 * page scrolls. From `md` they sit in the canvas's 12-column grid, which is exactly the height
 * left under the banner: the page never scrolls (decisions, 2026-12-10, «No page scroll»). The
 * first and last rows take their tiles' height, the middle row the rest, and what does not fit
 * scrolls inside its tile (the notices inside the board).
 */
export function HomePage({ isAdmin }: HomePageProps) {
  return (
    <>
      <title>Início · OGLAB</title>
      <PageTitle className="sr-only">Início</PageTitle>
      <div className="mt-6 flex flex-col gap-2.5 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:mt-0 md:grid-rows-[minmax(0,auto)_minmax(0,1fr)_minmax(0,1fr)]">
        <GreetingTile isAdmin={isAdmin} className={`md:col-span-5 md:col-start-1 md:row-start-1 ${tileFit}`} />
        <FeedsTile className={`md:col-span-7 md:col-start-6 md:row-span-2 md:row-start-1 ${tileFit}`} />
        <NoticesTile isAdmin={isAdmin} className={`md:col-span-5 md:col-start-1 md:row-span-2 md:row-start-2 ${tileFit}`} />
        <DiaryTile className={`md:col-span-7 md:col-start-6 md:row-start-3 ${tileFit}`} />
      </div>
    </>
  );
}

// From `md` a tile is never taller than its share of the window: what does not fit scrolls inside it.
const tileFit = 'md:min-h-0 md:scroll-inside';

/** «Feeds fixados»: empty until Discussões and Comunidade have contracts (first delivery). */
function FeedsTile({ className }: { readonly className: string }) {
  const titleId = useId();

  return (
    <Tile tone="deep-green" labelledBy={titleId} className={className}>
      <TileTitle id={titleId}>Feeds fixados</TileTitle>
      <TileEmptyState
        icon={<HomeIcon name="feeds" />}
        title="Nenhum feed fixado."
        hint="Os feeds que você fixar em Discussões e Comunidade vão aparecer aqui."
      />
    </Tile>
  );
}

/** «Diário fixado»: empty, with no link, until the Diários page exists (first delivery). */
function DiaryTile({ className }: { readonly className: string }) {
  const titleId = useId();

  return (
    <Tile tone="gold" labelledBy={titleId} className={className}>
      <TileTitle id={titleId}>Diário fixado</TileTitle>
      <TileEmptyState
        icon={<HomeIcon name="leaf" />}
        title="Nenhum diário fixado."
        hint="O diário que você fixar em Diários vai aparecer aqui."
      />
    </Tile>
  );
}
