import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';

interface PageTitleProps {
  readonly children: string;
  readonly className?: string;
}

/**
 * The page's h1, and the one arrival mechanism of the app: it takes focus when the page
 * appears and whenever the path changes, so a screen reader announces the new page and focus
 * never drops to <body> after a navigation. `tabIndex={-1}` makes it focusable from code only.
 */
export function PageTitle({ children, className = '' }: PageTitleProps) {
  const ref = useRef<HTMLHeadingElement>(null);
  const { pathname } = useLocation();

  useEffect(() => {
    ref.current?.focus();
  }, [pathname]);

  return (
    <h1 ref={ref} tabIndex={-1} className={`text-display font-bold ${className}`}>
      {children}
    </h1>
  );
}
