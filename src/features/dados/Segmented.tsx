interface SegmentedProps<T extends string> {
  /** The group's name, such as «Período». */
  readonly label: string;
  readonly options: readonly { readonly value: T; readonly label: string }[];
  readonly value: T;
  readonly onChange: (value: T) => void;
}

/**
 * A row of toggle buttons where one is pressed (`aria-pressed`), drawn as Diários' filter: the
 * pressed one is filled `off-white`, the others plain. An invisible semibold copy keeps each
 * button as wide in both states.
 */
export function Segmented<T extends string>({ label, options, value, onChange }: SegmentedProps<T>) {
  return (
    <div role="group" aria-label={label} className="inline-flex flex-none gap-0.5 rounded-[1.375rem] bg-plant-black/35 p-0.75">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => {
            onChange(option.value);
          }}
          className={`grid h-9.5 cursor-pointer items-center rounded-[1.1875rem] border border-transparent px-3.5 font-medium whitespace-nowrap ${option.value === value ? 'bg-off-white font-semibold text-plant-black forced-colors:border-[Highlight]' : 'hover:bg-off-white/10'}`}
        >
          <span className="col-start-1 row-start-1">{option.label}</span>
          <span aria-hidden="true" className="invisible col-start-1 row-start-1 font-semibold">
            {option.label}
          </span>
        </button>
      ))}
    </div>
  );
}
