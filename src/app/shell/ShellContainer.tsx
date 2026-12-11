import type { ReactNode } from 'react';

interface ShellContainerProps {
  readonly children: ReactNode;
  /**
   * From `md`, fill the parent's height and lay the children out as a column, so a page can
   * share the window's height between its parts (decisions, 2026-12-10, «No page scroll»).
   */
  readonly fill?: boolean;
}

/**
 * Centred container shared by the banner's logo and every page (§8 common container).
 * The window margin sits outside it, so on a wide window the inner box is exactly
 * `max-w-shell` (1460 px, as in the mockups).
 */
export function ShellContainer({ children, fill = false }: ShellContainerProps) {
  return (
    <div className={`px-4 sm:px-6 ${fill ? 'md:h-full' : ''}`}>
      <div className={`mx-auto w-full max-w-shell ${fill ? 'md:flex md:h-full md:flex-col' : ''}`}>{children}</div>
    </div>
  );
}
