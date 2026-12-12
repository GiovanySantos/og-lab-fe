import { useId } from 'react';

import { Tile, TileTitle } from '../../../components/Tile';
import type { useHealthSummary, useUsage } from '../api/dataApi';
import type { HealthRange } from '../api/dataContract';
import { DataState } from '../DataState';
import { formatCount, formatDecimal, formatMs, formatShare, rangeLabels } from '../dataFormat';

interface SignalsTileProps {
  readonly summary: ReturnType<typeof useHealthSummary>;
  readonly usage: ReturnType<typeof useUsage>;
  readonly range: HealthRange;
  readonly className?: string;
}

/**
 * «Sinais vitais», the four golden signals: traffic (requests per minute), errors (the share of
 * 5xx answers), latency (p95, with p50 and p99) and saturation (today's share of the free plan's
 * Worker requests, the limit the app would hit first).
 */
export function SignalsTile({ summary, usage, range, className = '' }: SignalsTileProps) {
  const titleId = useId();

  return (
    <Tile tone="deep-green" labelledBy={titleId} className={className}>
      <TileTitle id={titleId}>Sinais vitais</TileTitle>
      <dl className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <DataState query={summary} loading="Carregando os sinais…">
          {(data) => (
            <>
              <Signal
                name="Tráfego"
                value={`${formatDecimal(data.perMinute)}/min`}
                note={`${formatCount(data.requests)} requisições ${rangeLabels[range].long}`}
              />
              <Signal
                name="Erros"
                value={formatShare(data.serverErrors, data.requests)}
                note={`${formatCount(data.serverErrors)} erros 5xx · ${formatCount(data.clientErrors)} respostas 4xx`}
              />
              <Signal
                name="Latência p95"
                value={formatMs(data.latencyMs.p95)}
                note={`p50 ${formatMs(data.latencyMs.p50)} · p99 ${formatMs(data.latencyMs.p99)}`}
              />
            </>
          )}
        </DataState>
        <DataState query={usage} loading="Carregando o uso…">
          {(data) => (
            <Signal
              name="Saturação"
              value={formatShare(data.workerRequests.used, data.workerRequests.limit)}
              note="da cota diária do plano gratuito"
            />
          )}
        </DataState>
      </dl>
    </Tile>
  );
}

function Signal({ name, value, note }: { readonly name: string; readonly value: string; readonly note: string }) {
  return (
    <div className="flex min-w-0 flex-col rounded-[1.375rem] bg-plant-black/25 px-4 py-2.5">
      <dt className="text-sm font-semibold">{name}</dt>
      <dd className="text-2xl font-bold">{value}</dd>
      <dd className="text-sm">{note}</dd>
    </div>
  );
}
