import { Link, type LinkProps } from 'react-router';

import { type ButtonVariant, buttonClasses } from './buttonClasses';

/** A link's looks: never `danger`, which marks an action that ends sessions or deletes. */
export type ButtonLinkVariant = Exclude<ButtonVariant, 'danger'>;

interface ButtonLinkProps extends Omit<LinkProps, 'className'> {
  readonly variant?: ButtonLinkVariant;
  readonly className?: string;
}

/**
 * A link that leads to a screen but looks like a `Button`, such as a live class card's action.
 * It is never `unavailable`: a destination that does not exist yet is an `UnavailableAction`,
 * a disabled button, never a link (NAV-02). Nor is it `danger`: leading to a screen ends nothing.
 */
export function ButtonLink({ variant = 'primary', className = '', ...rest }: ButtonLinkProps) {
  return <Link {...rest} className={`${buttonClasses(variant)} ${className}`} />;
}
