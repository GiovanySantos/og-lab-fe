import { useId } from 'react';

import { Tile, TileTitle } from '../../../components/Tile';
import type { useRetentionInsights } from '../api/dataApi';
import { DataState } from '../DataState';
import { dayLabel, formatGroup } from '../insightsFormat';

interface RetentionTileProps {
  readonly retention: ReturnType<typeof useRetentionInsights>;
  readonly className?: string;
}

/**
 * «Retenção»: the accounts created in each week of the period, and the share of them that
 * opened the app in their week 0, 1, 2… after joining. A table, each share on a fill of one hue
 * from faint to full (dataviz: sequential, the number always written); a week of fewer than
 * five accounts shows no share.
 */
export function RetentionTile({ retention, className = '' }: RetentionTileProps) {
  const titleId = useId();

  return (
    <Tile tone="dark" labelledBy={titleId} className={className}>
      <TileTitle id={titleId}>Retenção por semana de entrada</TileTitle>
      <DataState query={retention} loading="Carregando a retenção…">
        {(data) => {
          const columns = Array.from(
            {
              length: Math.max(0, ...data.cohorts.map((cohort) => cohort.weeks.length)),
            },
            (_, week) => week,
          );

          if (data.cohorts.length === 0) {
            return (
              <p role="status" className="text-sm">
                Nenhuma conta nova no período.
              </p>
            );
          }

          return (
            <div className="flex min-h-0 flex-col gap-2">
              <p className="text-sm">% das contas de cada semana que abriram o app na semana 0, 1, 2… depois de entrar.</p>
              <div className="overflow-x-auto">
                <table className="w-full border-separate border-spacing-[2px] text-center text-sm tabular-nums">
                  <caption className="sr-only">Retenção por semana de entrada</caption>
                  <thead>
                    <tr>
                      <th scope="col" className="text-left font-semibold">
                        Semana
                      </th>
                      <th scope="col" className="text-right font-semibold">
                        Contas
                      </th>
                      {columns.map((week) => (
                        <th key={week} scope="col" className="font-semibold">
                          S{week}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.cohorts.map((cohort) => (
                      <tr key={cohort.week}>
                        <th scope="row" className="text-left font-normal whitespace-nowrap">
                          {dayLabel(cohort.week)}
                        </th>
                        <td className="text-right whitespace-nowrap">{formatGroup(cohort.accounts)}</td>
                        {columns.map((week) => {
                          const share = cohort.weeks[week];
                          return share === undefined ? (
                            <td key={week} />
                          ) : (
                            <td key={week} className="relative rounded-md px-1 py-0.5 whitespace-nowrap">
                              <span
                                aria-hidden="true"
                                className="absolute inset-0 rounded-md bg-success-green forced-colors:hidden"
                                style={{ opacity: 0.1 + (share / 100) * 0.75 }}
                              />
                              <span className="relative">{share} %</span>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        }}
      </DataState>
    </Tile>
  );
}
