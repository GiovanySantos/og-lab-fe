import type { ReactNode } from 'react';

import { Button } from './Button';

interface TileMessageProps {
  readonly role: 'status' | 'alert';
  readonly title: string;
  readonly hint?: string | undefined;
  readonly onRetry?: (() => void) | undefined;
  /** Another way on, such as a link. */
  readonly children?: ReactNode;
}

/** What a tile says instead of its content: loading, empty or failed, centred in the room it has. */
export function TileMessage({ role, title, hint, onRetry, children }: TileMessageProps) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-2 py-6 text-center">
      <div role={role} className="flex flex-col gap-1">
        <p className="font-semibold">{title}</p>
        {hint !== undefined && <p className="max-w-80 text-sm">{hint}</p>}
      </div>
      {onRetry !== undefined && (
        <Button variant="secondary" onClick={onRetry}>
          Tentar novamente
        </Button>
      )}
      {children}
    </div>
  );
}
