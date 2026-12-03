import type { ButtonHTMLAttributes, Ref } from 'react';

import { type ButtonVariant, buttonClasses } from './buttonClasses';

export type { ButtonVariant } from './buttonClasses';

interface ButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'disabled' | 'type'> {
  readonly variant?: ButtonVariant;
  /** The action is designed but its destination does not exist yet (NAV-02): disabled. */
  readonly unavailable?: boolean;
  readonly type?: 'button' | 'submit';
  readonly className?: string;
  readonly ref?: Ref<HTMLButtonElement>;
}

export function Button({
  variant = 'primary',
  unavailable = false,
  type = 'button',
  className = '',
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      disabled={unavailable}
      className={`${buttonClasses(variant, unavailable)} ${className}`}
    />
  );
}
