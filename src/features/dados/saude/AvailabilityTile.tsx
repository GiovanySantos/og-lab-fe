import { useId } from 'react';

import { Tile, TileTitle } from '../../../components/Tile';
import type { useAvailability } from '../api/dataApi';
import { type Availability, type TargetAvailability, rangeMinutes } from '../api/dataContract';
import { DataState } from '../DataState';
import { formatDataInstant, formatShare, fullSeries, targetLabel } from '../dataFormat';

interface AvailabilityTileProps {
  readonly availability: ReturnType<typeof useAvailability>;
  readonly className?: string;
}

/**
 * «Disponibilidade»: what `oglab-monitor`'s probes saw, every 5 minutes, per target: the share
 * that answered, a strip with one cell per bucket and the last failure. The strip is drawn
 * only: its count of failed buckets is in the text.
 */
export function AvailabilityTile({ availability, className = '' }: AvailabilityTileProps) {
  const titleId = useId();

  return (
    <Tile tone="green" labelledBy={titleId} className={className}>
      <TileTitle id={titleId}>Disponibilidade</TileTitle>
      <DataState query={availability} loading="Carregando a disponibilidade…">
        {(data) =>
          data.targets.length === 0 ? (
            <p role="status" className="text-sm">
              Nenhuma verificação no período.
            </p>
          ) : (
            <ul className="flex min-h-0 flex-col gap-2.5 md:scroll-inside">
              {data.targets.map((target) => (
                <li key={target.target}>
                  <Target target={target} data={data} />
                </li>
              ))}
            </ul>
          )
        }
      </DataState>
    </Tile>
  );
}

function Target({ target, data }: { readonly target: TargetAvailability; readonly data: Availability }) {
  const cells = fullSeries(target.series, data.generatedAt, rangeMinutes[data.range], data.bucketMinutes, (start) => ({
    start,
    probes: 0,
    up: 0,
  }));
  const failed = cells.filter((cell) => cell.up < cell.probes).length;

  return (
    <div className="flex flex-col gap-1.5 rounded-[1.375rem] bg-plant-black/25 px-4 py-3">
      <p className="flex items-baseline justify-between gap-2">
        <span className="font-semibold">{targetLabel(target.target)}</span>
        <span className="text-xl font-bold tabular-nums">{formatShare(target.up, target.probes)}</span>
      </p>
      <div aria-hidden="true" className="flex h-4 gap-[2px]">
        {cells.map((cell) => (
          <span
            key={cell.start}
            data-cell={cell.probes === 0 ? 'empty' : cell.up < cell.probes ? 'down' : 'up'}
            className={`min-w-0 flex-1 rounded-[3px] forced-colors:border forced-colors:border-[CanvasText] ${cell.probes === 0 ? 'bg-off-white/15' : cell.up < cell.probes ? 'bg-og-gold forced-colors:bg-[CanvasText]' : 'bg-off-white/80'}`}
          />
        ))}
      </div>
      <p className="text-sm">
        {target.up} de {target.probes} verificações responderam
        {failed > 0 ? `; ${String(failed)} ${failed === 1 ? 'intervalo teve' : 'intervalos tiveram'} falha` : ''}.{' '}
        {target.lastDownAt === null ? 'Nenhuma falha no período.' : `Última falha: ${formatDataInstant(target.lastDownAt)}.`}
      </p>
    </div>
  );
}
