import { PageTitle } from '../../components/PageTitle';
import { InstallTile } from '../instalar/InstallTile';
import { GreetingTile } from './GreetingTile';
import { NoticesTile } from './NoticesTile';
import { PinnedDiaryTile } from './PinnedDiaryTile';
import { PinnedFeedsTile } from './PinnedFeedsTile';

interface HomePageProps {
  /** Admins also get «Novo aviso», the notice edits and «Editar regras»; og-lab-be decides anyway. */
  readonly isAdmin: boolean;
}

/**
 * «Início» in mosaic (docs/specs/home.md): on a phone that can install the app, the invitation
 * to install it first (`InstallTile`, never from `md`), then the greeting with the community rules, the pinned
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
        <InstallTile />
        <GreetingTile isAdmin={isAdmin} className={`md:col-span-5 md:col-start-1 md:row-start-1 ${tileFit}`} />
        <PinnedFeedsTile className={`md:col-span-7 md:col-start-6 md:row-span-2 md:row-start-1 ${tileFit}`} />
        <NoticesTile isAdmin={isAdmin} className={`md:col-span-5 md:col-start-1 md:row-span-2 md:row-start-2 ${tileFit}`} />
        <PinnedDiaryTile className={`md:col-span-7 md:col-start-6 md:row-start-3 ${tileFit}`} />
      </div>
    </>
  );
}

// From `md` a tile is never taller than its share of the window: what does not fit scrolls inside it.
const tileFit = 'md:min-h-0 md:scroll-inside';
