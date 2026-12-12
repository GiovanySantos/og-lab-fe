import { useState } from 'react';

import { formatCount } from './dataFormat';

export interface ChartBar {
  readonly key: string;
  /** The bucket's name, such as «15:00». */
  readonly label: string;
  readonly value: number;
}

interface BarChartProps {
  /** Names the chart's table for screen readers, such as «Requisições por hora». */
  readonly caption: string;
  /** The value's name in the tooltip and the table, such as «requisições». */
  readonly unit: string;
  readonly bars: readonly ChartBar[];
  /** The bars' fill: a token class, the one series of the chart. */
  readonly barClass: string;
  /** Layout only, such as the height. */
  readonly className?: string;
}

/**
 * One series of bars over time, in HTML (dataviz rules: thin bars 2 px apart, 4 px rounded
 * tops on the baseline, a recessive top value and the first and last bucket under the axis).
 * Hovering a column shows its bucket and value; the bars are hidden from assistive technology,
 * which reads the same numbers in a table.
 */
export function BarChart({ caption, unit, bars, barClass, className = '' }: BarChartProps) {
  const [hovered, setHovered] = useState<number | null>(null);
  const max = Math.max(0, ...bars.map((bar) => bar.value));
  const shown = hovered === null ? undefined : bars[hovered];

  return (
    <figure className={`relative flex min-h-0 flex-col gap-1 ${className}`}>
      <div aria-hidden="true" className="flex items-baseline justify-between text-xs text-off-white/75">
        <span>{formatCount(max)}</span>
        {shown !== undefined && (
          <span className="rounded-full bg-plant-black/60 px-2 py-0.5 font-semibold text-off-white">
            {shown.label} · {formatCount(shown.value)} {unit}
          </span>
        )}
      </div>
      <div
        aria-hidden="true"
        className="flex min-h-12 flex-1 items-end gap-[2px] border-b border-off-white/25"
        onMouseLeave={() => {
          setHovered(null);
        }}
      >
        {bars.map((bar, index) => (
          <div
            key={bar.key}
            data-bar=""
            className={`flex h-full min-w-0 flex-1 items-end ${hovered === index ? 'bg-off-white/8' : ''}`}
            onMouseEnter={() => {
              setHovered(index);
            }}
          >
            <div
              className={`w-full rounded-t-[4px] forced-colors:bg-[CanvasText] ${barClass}`}
              style={{ height: max === 0 || bar.value === 0 ? '0' : `max(2px, ${String((bar.value / max) * 100)}%)` }}
            />
          </div>
        ))}
      </div>
      <div aria-hidden="true" className="flex justify-between text-xs text-off-white/75">
        <span>{bars[0]?.label}</span>
        <span>{bars.at(-1)?.label}</span>
      </div>
      <table className="sr-only">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Início</th>
            <th scope="col">{unit}</th>
          </tr>
        </thead>
        <tbody>
          {bars.map((bar) => (
            <tr key={bar.key}>
              <th scope="row">{bar.label}</th>
              <td>{formatCount(bar.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
