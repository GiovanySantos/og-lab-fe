import { PageTitle } from '../../../components/PageTitle';
import { ToastProvider } from '../../../components/Toast';
import { appEnvironmentOf } from '../../../lib/appEnvironment';
import { LiveAgendaTile } from './LiveAgendaTile';
import { TracksTile } from './TracksTile';
import { UsageTile } from './UsageTile';
import { VideoRequestsTile } from './VideoRequestsTile';

/**
 * `/gestao/academia`, «Gestão › Academia» (the Academia's shared contract, 2026-12-31, section 6;
 * canvas «Telas da Academia OG», screen 5): four tiles. On the top row the month's live hours and
 * video space (`UsageTile`) and the live agenda (`LiveAgendaTile`); under them the recorded
 * courses' «Pedidos de vídeo» (`VideoRequestsTile`) and «Trilhas e cursos» (`TracksTile`). From `md`
 * the grid is the height left under the banner and the page never scrolls; on a phone the tiles
 * stack. One toast area serves the tiles.
 */
export function GestaoAcademiaPage() {
  return (
    <ToastProvider>
      <title>Gestão › Academia · OGLAB</title>
      <PageTitle className="sr-only">Gestão › Academia</PageTitle>
      <div className="mt-6 flex flex-col gap-2.5 md:mt-0 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-2">
        <UsageTile env={appEnvironmentOf(window.location.hostname)} className="md:col-span-5 md:min-h-0" />
        <LiveAgendaTile className="md:col-span-7 md:min-h-0" />
        <VideoRequestsTile className="md:col-span-6 md:min-h-0" />
        <TracksTile className="md:col-span-6 md:min-h-0" />
      </div>
    </ToastProvider>
  );
}
