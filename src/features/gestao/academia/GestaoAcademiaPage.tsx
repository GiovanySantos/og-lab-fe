import { useId } from 'react';

import { PageTitle } from '../../../components/PageTitle';
import { ToastProvider } from '../../../components/Toast';
import { Tile, TileEmptyState, TileTitle } from '../../../components/Tile';
import { AcademiaIcon } from '../../academia/academiaIcons';
import { LiveAgendaTile } from './LiveAgendaTile';
import { TracksTile } from './TracksTile';
import { VideoRequestsTile } from './VideoRequestsTile';

interface SlotProps {
  readonly title: string;
  readonly className: string;
  readonly tone: 'gold' | 'dark';
}

/** A tile the next pull requests fill: its title now, its content later. */
function Slot({ title, className, tone }: SlotProps) {
  const titleId = useId();

  return (
    <Tile tone={tone} labelledBy={titleId} className={className}>
      <TileTitle id={titleId}>{title}</TileTitle>
      <TileEmptyState
        icon={<AcademiaIcon name="clock" />}
        title="Em construção."
        hint="Este bloco chega com a próxima parte da Academia."
      />
    </Tile>
  );
}

/**
 * `/gestao/academia`, «Gestão › Academia» (the Academia's shared contract, 2026-12-31, section 6;
 * canvas «Telas da Academia OG», screen 5): the frame of four tiles that the other Academia pull
 * requests fill. On the top row the month's live hours (the usage pull request) and the live
 * agenda (`LiveAgendaTile`); under them the recorded courses' «Pedidos de vídeo»
 * (`VideoRequestsTile`) and «Trilhas e cursos» (`TracksTile`). From `md` the grid is the height left
 * under the banner and the page never scrolls; on a phone the tiles stack. One toast area serves the tiles.
 */
export function GestaoAcademiaPage() {
  return (
    <ToastProvider>
      <title>Gestão › Academia · OGLAB</title>
      <PageTitle className="sr-only">Gestão › Academia</PageTitle>
      <div className="mt-6 flex flex-col gap-2.5 md:mt-0 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-2">
        <Slot tone="gold" title="Aulas ao vivo no mês" className="md:col-span-5 md:min-h-0" />
        <LiveAgendaTile className="md:col-span-7 md:min-h-0" />
        <VideoRequestsTile className="md:col-span-6 md:min-h-0" />
        <TracksTile className="md:col-span-6 md:min-h-0" />
      </div>
    </ToastProvider>
  );
}
