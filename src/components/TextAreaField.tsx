import { type Ref, type TextareaHTMLAttributes, useId, useState } from 'react';

import { FieldNeedMark } from './FieldNeed';
import { type FieldNeed, needProps } from './fieldNeedProps';
import { fieldErrorClasses, fieldFillClasses } from './fieldErrorClasses';
import { ReservedMessage } from './ReservedMessage';

interface TextAreaFieldProps
  extends Omit<
    TextareaHTMLAttributes<HTMLTextAreaElement>,
    'aria-describedby' | 'aria-invalid' | 'className' | 'id' | 'name' | 'onChange' | 'value'
  > {
  readonly label: string;
  /** Whether the field must be filled: every field says it (`FieldNeed`). */
  readonly need: FieldNeed;
  readonly name: string;
  /** The limit in code points, counted as the person types («120 de 500 caracteres»). */
  readonly maxLength: number;
  readonly error?: string | undefined;
  readonly defaultValue?: string;
  readonly ref?: Ref<HTMLTextAreaElement>;
  /** Tailwind rows, such as `min-h-40`. */
  readonly sizeClassName?: string;
  /** As `TextField`'s: every error the field can show, whose room is then kept from the start. */
  readonly errorMessages?: readonly string[] | undefined;
}

/** Code points after trimming, as the backend counts them. */
function countOf(value: string): number {
  return Array.from(value.normalize('NFC').trim()).length;
}

/**
 * A labelled multi-line field with `TextField`'s look and rules, and a live count of its limit
 * under it, which describes it. The limit is a message, never a `maxlength` that cuts what a
 * person pastes; going over it turns the count semibold `og-gold` (`alert-red` falls under 4.5:1 on a filled dialog) and adds «, acima do limite».
 */
export function TextAreaField({
  label,
  need,
  maxLength,
  error,
  defaultValue = '',
  ref,
  sizeClassName = 'min-h-32',
  errorMessages,
  ...props
}: TextAreaFieldProps) {
  const fieldId = useId();
  const countId = `${fieldId}-contagem`;
  const errorId = `${fieldId}-erro`;
  const [count, setCount] = useState(() => countOf(defaultValue));
  const invalid = error !== undefined;
  const over = count > maxLength;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline gap-x-1.5">
        <label htmlFor={fieldId} className="font-semibold">
          {label}
        </label>
        <FieldNeedMark need={need} />
      </div>
      <textarea
        {...props}
        {...needProps(need)}
        ref={ref}
        id={fieldId}
        defaultValue={defaultValue}
        onChange={(event) => {
          setCount(countOf(event.currentTarget.value));
        }}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={invalid ? `${countId} ${errorId}` : countId}
        className={`${sizeClassName} w-full min-w-0 resize-y rounded-lg px-4 py-3 ${fieldFillClasses}`}
      />
      <p id={countId} className={`text-sm ${over ? 'font-semibold text-og-gold' : 'text-green-gray'}`}>
        {count.toLocaleString('pt-BR')} de {maxLength.toLocaleString('pt-BR')} caracteres
        {over ? ', acima do limite' : ''}
      </p>
      {errorMessages !== undefined ? (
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
