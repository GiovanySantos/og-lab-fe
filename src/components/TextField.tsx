import { type InputHTMLAttributes, type ReactNode, type Ref, useId } from 'react';

import { FieldNeedMark } from './FieldNeed';
import { type FieldNeed, needProps } from './fieldNeedProps';
import { fieldErrorClasses, fieldFillClasses } from './fieldErrorClasses';
import { ReservedMessage } from './ReservedMessage';

interface TextFieldProps
  extends Omit<
    InputHTMLAttributes<HTMLInputElement>,
    'aria-describedby' | 'aria-invalid' | 'className' | 'id' | 'name'
  > {
  /** Visible label, tied to the input. */
  readonly label: string;
  /** Whether the field must be filled: every field says it (`FieldNeed`). */
  readonly need: FieldNeed;
  readonly name: string;
  /** A short rule under the input, in green-gray, that describes it (`aria-describedby`). */
  readonly hint?: string | undefined;
  /** Shown below the input in alert red, described by it and marked `aria-invalid`. */
  readonly error?: string | undefined;
  readonly ref?: Ref<HTMLInputElement>;
  readonly className?: string;
  /**
   * Every error the field can show. With it the error's room is kept from the first render, as
   * tall as the longest message, so an error appearing never moves what lies under the field
   * (design-system.md, «Layout stability»).
   */
  readonly errorMessages?: readonly string[] | undefined;
  /**
   * The id of the element, elsewhere in the form, that shows this field's error: the field then
   * draws no error of its own, and `error` only marks it invalid and describes it by that
   * element. For a field whose errors are long and whose rule is already drawn under it (the
   * new password's checklist), shown in the form's one message line instead.
   */
  readonly errorShownIn?: string | undefined;
  /**
   * A control on the label's row, after the label, such as «Esqueci minha senha» beside
   * «Senha atual»: before the input in the reading and Tab order, as it is drawn.
   */
  readonly labelAside?: ReactNode;
  /**
   * The label for screen readers only, for a field whose purpose its place already shows, such
   * as the search of «Gestão»'s «Pessoas» tile; give it a `placeholder` that says what to type.
   */
  readonly labelHidden?: boolean;
}


const inputClasses = `min-h-11.5 w-full min-w-0 rounded-lg px-4 ${fieldFillClasses}`;

/**
 * A labelled single-line input of the kit: a filled field with no border (`fieldFillClasses`),
 * 46 px tall like the buttons. An error is its message, opened by the alert mark, plus
 * `aria-invalid`, never colour alone.
 */
export function TextField({
  label,
  need,
  hint,
  error,
  ref,
  className = '',
  errorMessages,
  errorShownIn,
  labelAside,
  labelHidden = false,
  ...inputProps
}: TextFieldProps) {
  const inputId = useId();
  const hintId = `${inputId}-dica`;
  const errorId = errorShownIn ?? `${inputId}-erro`;
  const invalid = error !== undefined;
  const describedBy = [hint === undefined ? null : hintId, invalid ? errorId : null]
    .filter((id) => id !== null)
    .join(' ');

  return (
    <div className={`flex flex-col gap-2 short:gap-1.5 ${className}`}>
      {labelAside === undefined ? (
        labelHidden ? (
          <label htmlFor={inputId} className="sr-only">
            {label}
          </label>
        ) : (
          <div className="flex flex-wrap items-baseline gap-x-1.5">
            <label htmlFor={inputId} className="font-semibold">
              {label}
            </label>
            <FieldNeedMark need={need} />
          </div>
        )
      ) : (
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <div className="flex flex-wrap items-baseline gap-x-1.5">
            <label htmlFor={inputId} className="font-semibold">
              {label}
            </label>
            <FieldNeedMark need={need} />
          </div>
          {labelAside}
        </div>
      )}
      <input
        {...inputProps}
        {...needProps(need)}
        ref={ref}
        id={inputId}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={describedBy === '' ? undefined : describedBy}
        className={inputClasses}
      />
      {hint !== undefined && (
        <p id={hintId} className="text-sm text-green-gray">
          {hint}
        </p>
      )}
      {errorShownIn !== undefined ? null : errorMessages !== undefined ? (
        <ReservedMessage id={errorId} messages={errorMessages} message={error} messageClassName={fieldErrorClasses()} />
      ) : (
        invalid && (
          <p id={errorId} className={fieldErrorClasses()}>
            {error}
          </p>
        )
      )}
    </div>
  );
}
