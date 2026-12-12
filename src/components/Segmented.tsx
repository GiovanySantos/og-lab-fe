import { segmentClasses, segmentedClasses } from './segmentedClasses';

interface SegmentedProps<T extends string> {
  /** The group's name, such as «Período». */
  readonly label: string;
  readonly options: readonly { readonly value: T; readonly label: string }[];
  readonly value: T;
  readonly onChange: (value: T) => void;
}

/**
 * A row of toggle buttons where one is pressed (`aria-pressed`): the pressed one is filled
 * `off-white`, the others plain. An invisible semibold copy keeps each button as wide in both
 * states.
 */
export function Segmented<T extends string>({ label, options, value, onChange }: SegmentedProps<T>) {
  return (
    <div role="group" aria-label={label} className={segmentedClasses}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => {
            onChange(option.value);
          }}
          className={`cursor-pointer px-3.5 ${segmentClasses(option.value === value)}`}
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
