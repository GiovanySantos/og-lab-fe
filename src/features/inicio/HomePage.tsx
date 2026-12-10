import { useId } from 'react';

import { PageTitle } from '../../components/PageTitle';
import { Tile, TileTitle } from '../../components/Tile';
import { GreetingTile } from './GreetingTile';
import { HomeIcon } from './homeIcons';
import { NoticesTile } from './NoticesTile';

interface HomePageProps {
  /** Admins also get «Novo aviso», the notice edits and «Editar regras»; og-lab-be decides anyway. */
  readonly isAdmin: boolean;
}

/**
 * «Início» in mosaic (docs/specs/home.md): the greeting with the community rules, the pinned
 * feeds, the notice board and the pinned diary. On a phone the tiles stack in that order; from
 * `lg` they sit in the canvas's 12-column grid, each row at least the canvas's height (531 px
 * for members, 581 px for admins, whose menu is taller), growing rather than clipping.
 */
export function HomePage({ isAdmin }: HomePageProps) {
  const rows = isAdmin
    ? 'lg:grid-rows-[minmax(150px,auto)_minmax(191px,auto)_minmax(220px,auto)]'
    : 'lg:grid-rows-[minmax(140px,auto)_minmax(171px,auto)_minmax(200px,auto)]';

  return (
    <>
      <title>Início · OGLAB</title>
      <PageTitle className="sr-only">Início</PageTitle>
      <div className={`mt-6 flex flex-col gap-2.5 lg:grid lg:grid-cols-12 ${rows}`}>
        <GreetingTile isAdmin={isAdmin} className="lg:col-span-5 lg:col-start-1 lg:row-start-1" />
        <FeedsTile className="lg:col-span-7 lg:col-start-6 lg:row-span-2 lg:row-start-1" />
        <NoticesTile isAdmin={isAdmin} className="lg:col-span-5 lg:col-start-1 lg:row-span-2 lg:row-start-2" />
        <DiaryTile className="lg:col-span-7 lg:col-start-6 lg:row-start-3" />
      </div>
    </>
  );
}

/** «Feeds fixados»: empty until Discussões and Comunidade have contracts (first delivery). */
function FeedsTile({ className }: { readonly className: string }) {
  const titleId = useId();

  return (
    <Tile tone="deep-green" labelledBy={titleId} className={className}>
      <TileTitle id={titleId}>Feeds fixados</TileTitle>
      <p className="rounded-[1.375rem] bg-plant-black/30 px-4 py-3">Nenhum feed fixado.</p>
    </Tile>
  );
}

/** «Diário fixado»: empty, with no link, until the Diários page exists (first delivery). */
function DiaryTile({ className }: { readonly className: string }) {
  const titleId = useId();

  return (
    <Tile tone="gold" labelledBy={titleId} className={className}>
      <TileTitle id={titleId} icon={<HomeIcon name="leaf" />}>
        Diário fixado
      </TileTitle>
      <p className="mt-auto rounded-[1.375rem] bg-tile-dark/10 px-4 py-3 font-semibold">Nenhum diário fixado.</p>
    </Tile>
  );
}
