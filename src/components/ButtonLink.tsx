import { Link, type LinkProps } from 'react-router';

import { type ButtonVariant, buttonClasses } from './buttonClasses';

interface ButtonLinkProps extends Omit<LinkProps, 'className'> {
  readonly variant?: ButtonVariant;
  readonly className?: string;
}

/**
 * A link that leads to a screen but looks like a `Button`, such as a live class card's action.
 * It is never `unavailable`: a destination that does not exist yet is an `UnavailableAction`,
 * a disabled button, never a link (NAV-02).
 */
export function ButtonLink({ variant = 'primary', className = '', ...rest }: ButtonLinkProps) {
  return <Link {...rest} className={`${buttonClasses(variant)} ${className}`} />;
}
