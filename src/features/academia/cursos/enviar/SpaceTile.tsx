import { useId } from 'react';

import { ProgressBar } from '../../../../components/ProgressBar';
import { Tile, TileTitle } from '../../../../components/Tile';
import type { VideoLimits, VideoSpace } from '../../api/recordedCoursesContract';
import { formatBytes, formatDuration } from './videoRules';

interface SpaceTileProps {
  readonly space: VideoSpace;
  readonly limits: VideoLimits;
  readonly className?: string;
}

/**
 * «Espaço de vídeo»: the Academia's video space against its ceiling and the limits of one lesson.
 * Gold, with the chip «Envios pausados», while the space is full (reading 13).
 */
export function SpaceTile({ space, limits, className = '' }: SpaceTileProps) {
  const titleId = useId();
  const percent = space.ceilingBytes === 0 ? 100 : Math.min(100, Math.round((space.usedBytes / space.ceilingBytes) * 100));

  return (
    <Tile tone={space.paused ? 'gold' : 'deep-green'} labelledBy={titleId} className={className}>
      <div className="flex min-h-11 flex-wrap items-center gap-2.5">
        <TileTitle id={titleId}>Espaço de vídeo</TileTitle>
        {space.paused && (
          <span className="inline-flex h-7 items-center rounded-full border border-transparent bg-tile-dark/15 px-2.5 text-sm font-bold">
            Envios pausados
          </span>
        )}
      </div>
      <ProgressBar label="Espaço de vídeo usado" percent={percent} />
      <p className="text-sm">
        <span className="font-semibold">
          {formatBytes(space.usedBytes)} de {formatBytes(space.ceilingBytes)}
        </span>
        {space.paused
          ? '. O espaço encheu: novos pedidos e envios voltam quando a equipe liberar mais espaço.'
          : ` usados. Cada aula: até ${formatDuration(limits.maxDurationSeconds)} e ${formatBytes(limits.maxSizeBytes)}.`}
      </p>
    </Tile>
  );
}
