import { useId } from 'react';

import { Tile, TileTitle } from '../../../components/Tile';
import type { useHealthRoutes } from '../api/dataApi';
import type { RouteHealth } from '../api/dataContract';
import { DataState } from '../DataState';
import { formatCount, formatDecimal, formatMs } from '../dataFormat';

interface RoutesTileProps {
  readonly routes: ReturnType<typeof useHealthRoutes>;
  readonly className?: string;
}

const cell = 'border-b border-off-white/12 py-2 pr-3 text-right align-top tabular-nums';
const head = 'py-2 pr-3 font-semibold md:sticky md:top-0 md:bg-tile-deep-green';

/**
 * «Rotas»: each method and route template with its requests, requests per minute, 5xx and 4xx
 * answers and p95 latency, most requests first; the rows scroll inside the tile from `md`.
 */
export function RoutesTile({ routes, className = '' }: RoutesTileProps) {
  const titleId = useId();

  return (
    <Tile tone="deep-green" labelledBy={titleId} className={className}>
      <TileTitle id={titleId}>Rotas</TileTitle>
      <DataState query={routes} loading="Carregando as rotas…">
        {(data) =>
          data.items.length === 0 ? (
            <p role="status" className="text-sm">
              Nenhuma requisição no período.
            </p>
          ) : (
            <div role="region" aria-label="Tabela de rotas" tabIndex={0} className="min-h-0 flex-1 overflow-auto rounded-sm">
              <table className="w-full min-w-xl border-collapse text-left text-sm">
                <caption className="sr-only">Requisições por rota</caption>
                <thead>
                  <tr className="border-b border-off-white/25">
                    <th scope="col" className={`${head} text-left`}>
                      Rota
                    </th>
                    <th scope="col" className={`${head} text-right`}>
                      Requisições
                    </th>
                    <th scope="col" className={`${head} text-right`}>
                      Por minuto
                    </th>
                    <th scope="col" className={`${head} text-right`}>
                      5xx
                    </th>
                    <th scope="col" className={`${head} text-right`}>
                      4xx
                    </th>
                    <th scope="col" className={`${head} text-right`}>
                      p95
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((item) => (
                    <RouteRow key={`${item.method} ${item.route}`} item={item} />
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
      </DataState>
    </Tile>
  );
}

function RouteRow({ item }: { readonly item: RouteHealth }) {
  return (
    <tr>
      <th scope="row" className="border-b border-off-white/12 py-2 pr-3 text-left align-top font-normal">
        <span className="mr-2 inline-block rounded-full bg-plant-black/35 px-2 text-xs font-semibold">{item.method}</span>
        <span className="font-mono break-all">{item.route}</span>
      </th>
      <td className={cell}>{formatCount(item.requests)}</td>
      <td className={cell}>{formatDecimal(item.perMinute)}</td>
      <td className={cell}>{formatCount(item.serverErrors)}</td>
      <td className={cell}>{formatCount(item.clientErrors)}</td>
      <td className={cell}>{formatMs(item.latencyMs.p95)}</td>
    </tr>
  );
}
