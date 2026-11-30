import { type InputHTMLAttributes, type Ref, useId } from 'react';

interface CheckboxFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'aria-describedby' | 'className' | 'id' | 'type'> {
  /** Visible label, after the box, tied to it; a click on it toggles the box. */
  readonly label: string;
  /** A short note under the label that describes the box (`aria-describedby`). */
  readonly hint?: string | undefined;
  readonly ref?: Ref<HTMLInputElement> | undefined;
  readonly className?: string;
}

/**
 * A native checkbox of the §8 kit: a 20 px box in success green when checked (the browser
 * draws the mark and keeps its own contrast), its label after it, and the row at least 44 px
 * tall, so the label is the large target. Native, so keyboard, forced colours and form data
 * work as the browser does them.
 */
export function CheckboxField({ label, hint, ref, className = '', ...inputProps }: CheckboxFieldProps) {
  const inputId = useId();
  const hintId = `${inputId}-dica`;

  return (
    <div className={`flex flex-col ${className}`}>
      <div className="flex min-h-11 items-center gap-3">
        <input
          {...inputProps}
          ref={ref}
          id={inputId}
          type="checkbox"
          aria-describedby={hint === undefined ? undefined : hintId}
          className="size-5 shrink-0 cursor-pointer accent-success-green"
        />
        <label htmlFor={inputId} className="cursor-pointer py-2">
          {label}
        </label>
      </div>
      {hint !== undefined && (
        <p id={hintId} className="pl-8 text-sm text-green-gray">
          {hint}
        </p>
      )}
    </div>
  );
}
