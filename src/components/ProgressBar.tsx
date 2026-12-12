interface ProgressBarProps {
  /** Unique on the page, such as "Progresso de Fundamentos OG". */
  readonly label: string;
  /** Integer from 0 to 100, as sent by the server. */
  readonly percent: number;
  /** `tile`: on a mosaic tile, where the page's green edge would not show. */
  readonly surface?: 'page' | 'tile';
}

const trackClasses = {
  page: 'border-action-green bg-forest-green',
  tile: 'border-off-white/35 bg-plant-black/45',
} as const;

/**
 * The track's action-green border (4.17:1 on plant black) shows the bar's extent,
 * since its forest-green fill alone is 1.58:1. In forced colours the fill opts out
 * and uses the system Highlight, so the value stays visible.
 */
export function ProgressBar({ label, percent, surface = 'page' }: ProgressBarProps) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className={`h-2.5 w-full overflow-hidden rounded-full border ${trackClasses[surface]}`}
    >
      <div
        className="h-full rounded-full bg-success-green forced-colors:bg-[color:Highlight] forced-colors:forced-color-adjust-none"
        style={{ width: `${String(percent)}%` }}
      />
    </div>
  );
}
