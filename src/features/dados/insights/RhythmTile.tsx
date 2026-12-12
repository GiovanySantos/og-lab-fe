import { useId, useState } from 'react';

import { Tile, TileTitle } from '../../../components/Tile';
import type { useDiaryInsights } from '../api/dataApi';
import { DataState } from '../DataState';
import { formatCount } from '../dataFormat';
import { weekdayHour, weekdayLabels } from '../insightsFormat';

interface RhythmTileProps {
  readonly diaries: ReturnType<typeof useDiaryInsights>;
  readonly className?: string;
}

const hours = Array.from({ length: 24 }, (_, hour) => hour);


/**
 * «Ritmo da semana»: when the community writes, a 7 × 24 grid of the period's messages by
 * weekday and hour in America/Sao_Paulo, one hue from faint to full (dataviz: sequential). The
 * grid is decoration with its value on hover; the busiest moment is said in text, and the cells
 * with messages are in a table for screen readers.
 */
export function RhythmTile({ diaries, className = '' }: RhythmTileProps) {
  const titleId = useId();
  const [hovered, setHovered] = useState<string | null>(null);

  return (
    <Tile tone="deep-green" labelledBy={titleId} className={className}>
      <TileTitle id={titleId}>Ritmo da semana</TileTitle>
      <DataState query={diaries} loading="Carregando o ritmo…">
        {(data) => {
          const cells = new Map(data.heatmap.map((cell) => [`${String(cell.weekday)}-${String(cell.hour)}`, cell.messages]));
          const max = Math.max(0, ...data.heatmap.map((cell) => cell.messages));
          const peak = [...data.heatmap].sort((left, right) => right.messages - left.messages)[0];

          if (peak === undefined) {
            return (
              <p role="status" className="text-sm">
                Nenhuma mensagem no período.
              </p>
            );
          }

          return (
            <div className="flex min-h-0 flex-col gap-2">
              <p className="text-sm">
                Pico: {weekdayHour(peak.weekday, peak.hour)}, com {formatCount(peak.messages)}{' '}
                {peak.messages === 1 ? 'mensagem' : 'mensagens'}.
              </p>
              <p aria-hidden="true" className="h-5 text-xs">
                {hovered}
              </p>
              <div
                aria-hidden="true"
                className="grid grid-cols-[2.25rem_repeat(24,minmax(0,1fr))] gap-[2px] text-xs"
                onMouseLeave={() => {
                  setHovered(null);
                }}
              >
                {weekdayLabels.map((label, index) => (
                  <div key={label} className="contents">
                    <span className="self-center">{label}</span>
                    {hours.map((hour) => {
                      const value = cells.get(`${String(index + 1)}-${String(hour)}`) ?? 0;
                      return (
                        <div
                          key={hour}
                          data-cell=""
                          className="aspect-square min-h-2 rounded-[2px] bg-off-white forced-colors:bg-[CanvasText]"
                          style={{ opacity: value === 0 ? 0.06 : 0.2 + (value / max) * 0.8 }}
                          onMouseEnter={() => {
                            setHovered(`${weekdayHour(index + 1, hour)} · ${formatCount(value)} mensagens`);
                          }}
                        />
                      );
                    })}
                  </div>
                ))}
                <span />
                {hours.map((hour) => (
                  <span key={hour} className="text-center">
                    {hour % 6 === 0 ? hour : ''}
                  </span>
                ))}
              </div>
              <table className="sr-only">
                <caption>Mensagens por dia da semana e hora</caption>
                <thead>
                  <tr>
                    <th scope="col">Quando</th>
                    <th scope="col">mensagens</th>
                  </tr>
                </thead>
                <tbody>
                  {data.heatmap.map((cell) => (
                    <tr key={`${String(cell.weekday)}-${String(cell.hour)}`}>
                      <th scope="row">{weekdayHour(cell.weekday, cell.hour)}</th>
                      <td>{formatCount(cell.messages)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }}
      </DataState>
    </Tile>
  );
}
