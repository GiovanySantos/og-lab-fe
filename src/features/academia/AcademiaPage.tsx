import { PageTitle } from '../../components/PageTitle';
import { useLiveSummary } from './api/academyQueries';
import { liveState } from './api/liveSummaryContract';
import { AgendaTile, RoomsTile } from './LiveTiles';
import { ContinueTile, CoursesHeadTile, TracksTile } from './RecordedTiles';

/**
 * `/academia`, the entrance (docs/decisions/2026-12-31-academy-entrance.md; canvas «Telas da
 * Academia OG», 1a to 1c). From `md` a 12-column mosaic of tiles of uneven heights, like
 * Início: on the left, in greens, the recorded side («Cursos», «Continuar de onde parou»,
 * «Trilhas»), seven columns; on the right, in gold, the live side («Salas», «Agenda ao vivo»),
 * five. Each column stacks its own tiles, the last one takes the room left and scrolls inside,
 * and the page never scrolls. On a phone the tiles stack and the page scrolls; «Salas» comes
 * first only while a room is open (1a). Each side reads its own summary, so one failing never
 * hides the other.
 */
export function AcademiaPage() {
  const live = useLiveSummary();
  const roomOpen = live.data !== undefined && liveState(live.data) === 'now';

  return (
    <>
      <title>Academia OG · OGLAB</title>
      <PageTitle className="sr-only">Academia OG</PageTitle>
      <div className="mt-6 flex flex-col gap-2.5 md:mt-0 md:grid md:min-h-0 md:flex-1 md:grid-cols-12">
        <div className="contents md:col-span-7 md:flex md:min-h-0 md:flex-col md:gap-2.5">
          <CoursesHeadTile className="flex-none" />
          <ContinueTile className="flex-none md:min-h-56 short:md:min-h-48" />
          <TracksTile className={`md:min-h-0 md:flex-1 ${tileFit}`} />
        </div>
        <div className="contents md:col-span-5 md:flex md:min-h-0 md:flex-col md:gap-2.5">
          <RoomsTile className={`flex-none ${roomOpen ? 'max-md:-order-1' : ''}`} />
          <AgendaTile className={`max-md:min-h-60 md:min-h-0 md:flex-1 ${tileFit}`} />
        </div>
      </div>
    </>
  );
}

// From `md` the last tile of a column is never taller than the room left: what does not fit scrolls inside it.
const tileFit = 'md:scroll-inside';
