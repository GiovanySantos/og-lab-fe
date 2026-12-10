import { type InputHTMLAttributes, type Ref, useId } from 'react';

import { fieldErrorClasses } from './fieldErrorClasses';
import { ReservedMessage } from './ReservedMessage';

interface TextFieldProps
  extends Omit<
    InputHTMLAttributes<HTMLInputElement>,
    'aria-describedby' | 'aria-invalid' | 'className' | 'id' | 'name'
  > {
  /** Visible label, tied to the input. */
  readonly label: string;
  readonly name: string;
  /** A short rule under the input, in green-gray, that describes it (`aria-describedby`). */
  readonly hint?: string | undefined;
  /** Shown below the input in alert red, described by it and marked `aria-invalid`. */
  readonly error?: string | undefined;
  readonly ref?: Ref<HTMLInputElement>;
  readonly className?: string;
  /**
   * `pill` draws the error on a `plant-black` pill, for a field on a mosaic tile whose fill
   * would leave `alert-red` under 4.5:1 (the green tiles).
   */
  readonly errorTone?: 'plain' | 'pill';
  /**
   * Every error the field can show. With it the error's room is kept from the first render, as
   * tall as the longest message, so an error appearing never moves what lies under the field
   * (design-system.md, «Layout stability»).
   */
  readonly errorMessages?: readonly string[] | undefined;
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
export function TextField({
  label,
  hint,
  error,
  ref,
  className = '',
  errorTone = 'plain',
  errorMessages,
  ...inputProps
}: TextFieldProps) {
  const inputId = useId();
  const hintId = `${inputId}-dica`;
  const errorId = `${inputId}-erro`;
  const invalid = error !== undefined;
  const describedBy = [hint === undefined ? null : hintId, invalid ? errorId : null]
    .filter((id) => id !== null)
    .join(' ');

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
        aria-describedby={describedBy === '' ? undefined : describedBy}
        className={`${inputClasses} ${invalid ? 'border-alert-red' : 'border-action-green'}`}
      />
      {hint !== undefined && (
        <p id={hintId} className="text-sm text-green-gray">
          {hint}
        </p>
      )}
      {errorMessages !== undefined ? (
        <ReservedMessage id={errorId} messages={errorMessages} message={error} messageClassName={fieldErrorClasses(errorTone)} />
      ) : (
        invalid && (
          <p id={errorId} className={fieldErrorClasses(errorTone)}>
            {error}
          </p>
        )
      )}
    </div>
  );
}
