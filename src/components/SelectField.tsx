import { type ReactNode, type SelectHTMLAttributes, useId } from 'react';

import { fieldFillClasses } from './fieldErrorClasses';

interface SelectFieldProps
  extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'aria-describedby' | 'className' | 'id' | 'multiple' | 'name' | 'size'> {
  /** Visible label, tied to the list. */
  readonly label: string;
  readonly name: string;
  readonly className?: string;
  /** The `<option>`s. One is always chosen, so the field has no error of its own. */
  readonly children: ReactNode;
}

/** A labelled choice of one among several: the browser's own list, with `TextField`'s look. */
export function SelectField({ label, className = '', children, ...selectProps }: SelectFieldProps) {
  const selectId = useId();

  return (
    <div className={`flex flex-col gap-2 short:gap-1.5 ${className}`}>
      <label htmlFor={selectId} className="font-semibold">
        {label}
      </label>
      <select {...selectProps} id={selectId} className={`min-h-11.5 w-full min-w-0 rounded-lg px-3 ${fieldFillClasses}`}>
        {children}
      </select>
    </div>
  );
}
