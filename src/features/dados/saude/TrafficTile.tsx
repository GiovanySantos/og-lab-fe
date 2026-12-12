import { useId } from 'react';

import { Tile, TileTitle } from '../../../components/Tile';
import type { useHealthSummary } from '../api/dataApi';
import { type HealthSummary, rangeMinutes } from '../api/dataContract';
import { BarChart } from '../BarChart';
import { DataState } from '../DataState';
import { bucketLabel, fullSeries } from '../dataFormat';

interface TrafficTileProps {
  readonly summary: ReturnType<typeof useHealthSummary>;
  readonly className?: string;
}

/** «Tráfego»: requests per bucket and, under them on their own scale, the 5xx errors. */
export function TrafficTile({ summary, className = '' }: TrafficTileProps) {
  const titleId = useId();

  return (
    <Tile tone="dark" labelledBy={titleId} className={className}>
      <TileTitle id={titleId}>Tráfego</TileTitle>
      <DataState query={summary} loading="Carregando o tráfego…">
        {(data) => <Charts data={data} />}
      </DataState>
    </Tile>
  );
}

function Charts({ data }: { readonly data: HealthSummary }) {
  const buckets = fullBuckets(data);
  const bars = (pick: 'requests' | 'serverErrors') =>
    buckets.map((bucket) => ({
      key: bucket.start,
      label: bucketLabel(bucket.start, data.bucketMinutes),
      value: bucket[pick],
    }));

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1.5">
      <BarChart caption="Requisições por intervalo" unit="requisições" bars={bars('requests')} barClass="bg-success-green" className="min-h-20 flex-[3]" />
      <p className="text-sm font-semibold">Erros 5xx</p>
      <BarChart caption="Erros 5xx por intervalo" unit="erros 5xx" bars={bars('serverErrors')} barClass="bg-alert-red" className="min-h-14 flex-1" />
    </div>
  );
}

/** Every bucket of the period: the series lists only those that had requests. */
function fullBuckets(data: HealthSummary) {
  return fullSeries(data.series, data.generatedAt, rangeMinutes[data.range], data.bucketMinutes, (start) => ({
    start,
    requests: 0,
    serverErrors: 0,
  }));
}
