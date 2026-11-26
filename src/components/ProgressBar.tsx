interface ProgressBarProps {
  readonly label: string;
  /** Integer from 0 to 100, as sent by the server. */
  readonly percent: number;
}

export function ProgressBar({ label, percent }: ProgressBarProps) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className="h-2 w-full overflow-hidden rounded-full bg-forest-green"
    >
      <div className="h-full rounded-full bg-success-green" style={{ width: `${String(percent)}%` }} />
    </div>
  );
}
