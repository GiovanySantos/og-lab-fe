import type { ReactNode } from 'react';

interface CardListProps {
  readonly children: ReactNode;
}

export function CardList({ children }: CardListProps) {
  return (
    // role="list" keeps list semantics in Safari once the list style is removed.
    <ul role="list" className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {children}
    </ul>
  );
}
