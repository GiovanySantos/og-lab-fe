import type { ButtonHTMLAttributes, Ref } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'bar';

// §8: 46 px tall, 17 px text; every variant shares the geometry.
const baseClasses =
  'inline-flex min-h-11.5 items-center justify-center rounded-lg border px-5 text-center text-button font-semibold';

const variantClasses: Readonly<Record<ButtonVariant, string>> = {
  primary:
    'border-success-green bg-success-green text-plant-black hover:border-botanical-green hover:bg-botanical-green',
  secondary: 'border-action-green bg-plant-black text-off-white hover:bg-forest-green',
  // On the oglab-green top bar, where the secondary fill and hover barely differ from the bar.
  bar: 'border-off-white bg-transparent text-off-white hover:bg-plant-black',
};

// Whatever the variant: no fill, a dashed outline and no hover cue, so it never looks available.
const unavailableClasses = 'border-dashed border-green-gray bg-transparent text-green-gray';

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
      className={`${baseClasses} ${unavailable ? unavailableClasses : variantClasses[variant]} ${className}`}
    />
  );
}
