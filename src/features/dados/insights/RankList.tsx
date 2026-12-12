import { formatCount } from '../dataFormat';

export interface RankItem {
  readonly key: string;
  readonly label: string;
  /** Under the label, such as the diary's owner. */
  readonly detail?: string;
  readonly value: number;
  /** The value as read, such as «14 diários»; the count alone by default. */
  readonly text?: string;
}

interface RankListProps {
  /** The list's accessible name, such as «Genéticas mais levadas». */
  readonly label: string;
  readonly items: readonly RankItem[];
  /** The bar's length is the value over this, the largest value by default. */
  readonly max?: number;
}

/**
 * A ranking as horizontal bars, one series (dataviz rules: thin bars on a recessive track, the
 * value in text beside each). The bars are decoration: the label and the value are the text.
 */
export function RankList({ label, items, max }: RankListProps) {
  const top = max ?? Math.max(0, ...items.map((item) => item.value));

  return (
    <ol aria-label={label} className="flex flex-col gap-1.5">
      {items.map((item) => (
        <li key={item.key} className="flex flex-col gap-0.5 text-sm">
          <p className="flex items-baseline justify-between gap-2">
            <span className="min-w-0 font-semibold break-words">{item.label}</span>
            <span className="tabular-nums whitespace-nowrap">{item.text ?? formatCount(item.value)}</span>
          </p>
          {item.detail !== undefined && <p className="text-xs">{item.detail}</p>}
          <div aria-hidden="true" className="h-1.5 rounded-full bg-current/15">
            <div
              className="h-full rounded-full bg-current/80 forced-colors:bg-[CanvasText]"
              style={{ width: top === 0 ? '0' : `${String(Math.max(2, (item.value / top) * 100))}%` }}
            />
          </div>
        </li>
      ))}
    </ol>
  );
}
