import type { AcademyPersonHours } from '../api/dataContract';
import { formatDecimal, formatPersonHours, formatShare } from '../dataFormat';

interface PersonHoursMeterProps {
  /** Unique on the page, such as «Pessoas-hora do mês: Produção». */
  readonly label: string;
  readonly hours: AcademyPersonHours;
}

function width(part: number, scale: number): string {
  return `${String(scale === 0 ? 0 : (part / scale) * 100)}%`;
}

/**
 * The month's person-hours of the Academia's live classes as one stacked bar against the cap: the
 * used ones in `currentColor` at 80 %, the scheduled ones after them at 40 %, the free rest on the
 * 15 % track, so it reads on the dark tile and on gold alike (as `RankList` does). Once used and
 * scheduled pass the cap the bar's scale is their sum and a tick marks where the cap falls. The
 * bar is one image named with every number; the same numbers are the text around it: used and
 * scheduled against the cap above it, each part in the legend under it.
 */
export function PersonHoursMeter({ label, hours }: PersonHoursMeterProps) {
  const committed = hours.used + hours.scheduled;
  const over = committed > hours.cap;
  const scale = Math.max(hours.cap, committed);

  return (
    <div className="flex flex-col gap-1">
      <p className="flex flex-wrap justify-between gap-x-2 text-sm">
        <span className="font-semibold">Pessoas-hora do mês</span>
        <span className="tabular-nums">
          {formatDecimal(committed)} de {formatDecimal(hours.cap)} ({formatShare(committed, hours.cap)})
        </span>
      </p>
      <div
        role="img"
        aria-label={`${label}: ${formatDecimal(hours.used)} usadas e ${formatDecimal(hours.scheduled)} agendadas, de ${formatPersonHours(hours.cap)}`}
        className="relative flex h-2.5 w-full overflow-hidden rounded-full border border-transparent bg-current/15"
      >
        <div className="h-full bg-current/80 forced-colors:bg-[CanvasText]" style={{ width: width(hours.used, scale) }} />
        <div className="h-full bg-current/40 forced-colors:bg-[GrayText]" style={{ width: width(hours.scheduled, scale) }} />
        {over && (
          <div
            data-cap-mark=""
            className="absolute inset-y-0 w-0.5 bg-current forced-colors:bg-[CanvasText]"
            style={{ left: width(hours.cap, scale) }}
          />
        )}
      </div>
      <ul aria-label="Pessoas-hora por situação" className="flex flex-wrap gap-x-3 gap-y-0.5 text-sm tabular-nums">
        <Legend swatch="bg-current/80" name="Usadas" value={hours.used} />
        <Legend swatch="bg-current/40" name="Agendadas" value={hours.scheduled} />
        <Legend swatch="bg-current/15" name="Livres" value={hours.free} />
      </ul>
      {over && (
        <p className="text-sm tabular-nums">
          {formatDecimal(committed)} de {formatPersonHours(hours.cap)}: {formatDecimal(committed - hours.cap)} acima do teto do mês.
        </p>
      )}
    </div>
  );
}

function Legend({ swatch, name, value }: { readonly swatch: string; readonly name: string; readonly value: number }) {
  return (
    <li className="flex items-center gap-1.5">
      <span aria-hidden="true" className={`size-2.5 rounded-full border border-transparent ${swatch}`} />
      <span>
        {name} {formatDecimal(value)}
      </span>
    </li>
  );
}
