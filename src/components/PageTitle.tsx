import { type RefObject, useEffect, useRef } from 'react';
import { useLocation } from 'react-router';

interface PageTitleProps {
  readonly children: string;
  /** The id of a notice next to the title, read with it when the title takes focus. */
  readonly describedBy?: string | undefined;
  /**
   * A value whose change also sends focus to the title, for a page that swaps its content
   * without changing its path, such as the login page leaving `restoreFailed` for its form.
   */
  readonly focusKey?: string | undefined;
  /**
   * Stands for the path in deciding when to take focus, for a page whose path changes while it
   * stays the same screen: Diários from `md`, where opening another diary keeps the list and
   * focus on the item chosen.
   */
  readonly focusPath?: string | undefined;
  /** Lets the page send focus here too, such as before a failed read is tried again. */
  readonly titleRef?: RefObject<HTMLHeadingElement | null> | undefined;
  readonly className?: string;
}

/**
 * The page's h1, and the one arrival mechanism of the app: it takes focus when the page
 * appears and whenever the path changes, so a screen reader announces the new page and focus
 * never drops to <body> after a navigation. `tabIndex={-1}` makes it focusable from code only.
 */
export function PageTitle({ children, describedBy, focusKey, focusPath, titleRef, className = '' }: PageTitleProps) {
  const ownRef = useRef<HTMLHeadingElement>(null);
  const ref = titleRef ?? ownRef;
  const { pathname } = useLocation();
  const screen = focusPath ?? pathname;

  useEffect(() => {
    ref.current?.focus();
  }, [ref, screen, focusKey]);

  // `wrap-break-word`: a word longer than the line, such as «especialistas» at 320 px with
  // text spacing, breaks instead of overflowing the page (criterion 19.14).
  return (
    <h1
      ref={ref}
      tabIndex={-1}
      aria-describedby={describedBy}
      className={`text-display font-bold wrap-break-word ${className}`}
    >
      {children}
    </h1>
  );
}
