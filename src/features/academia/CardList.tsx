import type { ReactNode } from 'react';

// Whole class names, so Tailwind finds them in the source.
const columnClasses = {
  2: 'sm:grid-cols-2',
  3: 'sm:grid-cols-2 lg:grid-cols-3',
  4: 'sm:grid-cols-2 lg:grid-cols-4',
} as const;

export type CardListColumns = keyof typeof columnClasses;

interface CardListProps {
  /** Columns on a wide window; narrower windows step down to two, then one. */
  readonly columns: CardListColumns;
  readonly children: ReactNode;
}

export function CardList({ columns, children }: CardListProps) {
  return (
    // role="list" keeps list semantics in Safari once the list style is removed.
    <ul role="list" className={`grid gap-6 ${columnClasses[columns]}`}>
      {children}
    </ul>
  );
}
