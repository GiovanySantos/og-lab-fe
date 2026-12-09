import type { ReactNode } from 'react';

interface ShellContainerProps {
  readonly children: ReactNode;
}

/**
 * Centred container shared by the banner's logo and every page (§8 common container).
 * The window margin sits outside it, so on a wide window the inner box is exactly
 * `max-w-shell` (1460 px, as in the mockups).
 */
export function ShellContainer({ children }: ShellContainerProps) {
  return (
    <div className="px-4 sm:px-6">
      <div className="mx-auto w-full max-w-shell">{children}</div>
    </div>
  );
}
