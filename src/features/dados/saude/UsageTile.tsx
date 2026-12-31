import { useId } from 'react';

import { ProgressBar } from '../../../components/ProgressBar';
import { Tile, TileTitle } from '../../../components/Tile';
import type { useUsage } from '../api/dataApi';
import type { Allowance } from '../api/dataContract';
import { DataState } from '../DataState';
import { formatCount, formatDataTime, formatShare } from '../dataFormat';

interface UsageTileProps {
  readonly usage: ReturnType<typeof useUsage>;
  readonly className?: string;
}

/** From this share of a daily allowance the tile turns gold, so it is seen first. */
export const usageWarningShare = 0.8;

/**
 * «Plano gratuito hoje»: today's Worker requests, Analytics Engine writes and Durable Object
 * requests against the free plan's daily allowances, the requests per Worker and the invocations
 * that ended before the app could answer. Gold from 80 % of any allowance, the dark tile otherwise.
 */
export function UsageTile({ usage, className = '' }: UsageTileProps) {
  const titleId = useId();
  const warning =
    usage.data !== undefined &&
    [usage.data.workerRequests, usage.data.analyticsEngineWrites, usage.data.durableObjectRequests].some(({ used, limit }) => used >= limit * usageWarningShare);

  return (
    <Tile tone={warning ? 'gold' : 'dark'} labelledBy={titleId} className={className}>
      <TileTitle id={titleId}>Plano gratuito hoje</TileTitle>
      <DataState query={usage} loading="Carregando o uso…">
        {(data) => (
          <div className="flex min-h-0 flex-col gap-2.5 md:scroll-inside">
            <Meter name="Requisições dos Workers" allowance={data.workerRequests} />
            <Meter name="Gravações de métricas" allowance={data.analyticsEngineWrites} />
            <Meter name="Requisições dos Durable Objects" allowance={data.durableObjectRequests} />
            <ul aria-label="Requisições por Worker" className="flex flex-col gap-1 text-sm">
              {data.scripts.map((script) => (
                <li key={script.script} className="flex justify-between gap-2">
                  <span className="font-mono break-all">{script.script}</span>
                  <span className="tabular-nums whitespace-nowrap">
                    {formatCount(script.requests)}
                    {script.errors > 0 ? ` · ${formatCount(script.errors)} com erro` : ''}
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-sm">
              Encerradas antes da resposta: {formatCount(data.failures.exceededResources)} por limite de recursos,{' '}
              {formatCount(data.failures.scriptThrewException)} por exceção e {formatCount(data.failures.internalError)} por erro
              interno.
            </p>
            <p className="text-sm">A cota zera às {formatDataTime(data.resetsAt)} (00:00 UTC).</p>
          </div>
        )}
      </DataState>
    </Tile>
  );
}

function Meter({ name, allowance }: { readonly name: string; readonly allowance: Allowance }) {
  const percent = allowance.limit === 0 ? 100 : Math.min(100, Math.round((allowance.used / allowance.limit) * 100));

  return (
    <div className="flex flex-col gap-1">
      <p className="flex justify-between gap-2 text-sm">
        <span className="font-semibold">{name}</span>
        <span className="tabular-nums">
          {formatCount(allowance.used)} de {formatCount(allowance.limit)} ({formatShare(allowance.used, allowance.limit)})
        </span>
      </p>
      <ProgressBar label={name} percent={percent} />
    </div>
  );
}
