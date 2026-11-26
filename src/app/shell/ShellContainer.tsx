import type { ReactNode } from 'react';

interface ShellContainerProps {
  readonly children: ReactNode;
}

/** Centred container shared by the top bar and every page (§8 common container). */
export function ShellContainer({ children }: ShellContainerProps) {
  return <div className="mx-auto w-full max-w-shell px-4 sm:px-6">{children}</div>;
}
