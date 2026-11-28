import { type InputHTMLAttributes, type Ref, useId } from 'react';

interface TextFieldProps
  extends Omit<
    InputHTMLAttributes<HTMLInputElement>,
    'aria-describedby' | 'aria-invalid' | 'className' | 'id' | 'name'
  > {
  /** Visible label, tied to the input. */
  readonly label: string;
  readonly name: string;
  /** Shown below the input in alert red, described by it and marked `aria-invalid`. */
  readonly error?: string | undefined;
  readonly ref?: Ref<HTMLInputElement>;
  readonly className?: string;
}

// Browsers paint autofilled fields in their own colours; an inset shadow and the text fill
// colour, both §8 tokens, keep the field plant black with off-white text.
const inputClasses =
  'min-h-11.5 w-full min-w-0 rounded-lg border bg-plant-black px-4 text-base text-off-white autofill:[box-shadow:inset_0_0_0_1000px_var(--color-plant-black)] autofill:[-webkit-text-fill-color:var(--color-off-white)]';

/**
 * A labelled single-line input of the §8 kit: action-green border (4.17:1 on plant black),
 * 46 px tall like the buttons. An error is text plus `aria-invalid`, with an alert-red border
 * on top, never colour alone.
 */
export function TextField({ label, error, ref, className = '', ...inputProps }: TextFieldProps) {
  const inputId = useId();
  const errorId = `${inputId}-erro`;
  const invalid = error !== undefined;

  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      <label htmlFor={inputId} className="font-semibold">
        {label}
      </label>
      <input
        {...inputProps}
        ref={ref}
        id={inputId}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={invalid ? errorId : undefined}
        className={`${inputClasses} ${invalid ? 'border-alert-red' : 'border-action-green'}`}
      />
      {invalid && (
        <p id={errorId} className="text-alert-red">
          {error}
        </p>
      )}
    </div>
  );
}
