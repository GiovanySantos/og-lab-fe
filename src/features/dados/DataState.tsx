import type { ReactNode } from 'react';

import { Button } from '../../components/Button';
import { canRetry, dataFailureMessage } from './api/dataContract';

interface DataStateProps<T> {
  readonly query: {
    readonly data: T | undefined;
    readonly error: Error | null;
    readonly isPending: boolean;
    readonly refetch: () => Promise<unknown>;
  };
  /** «Carregando o tráfego…». */
  readonly loading: string;
  readonly children: (data: T) => ReactNode;
}

/**
 * A tile's body for one read: a status line while it loads, its alert with «Tentar novamente»
 * when it fails (none for a refusal of the account), and `children` once the answer is there.
 * A refetch keeps the last answer on screen, so «Atualizar» moves nothing.
 */
export function DataState<T>({ query, loading, children }: DataStateProps<T>) {
  if (query.data !== undefined) {
    return children(query.data);
  }
  if (query.isPending) {
    return (
      <p role="status" className="text-sm">
        {loading}
      </p>
    );
  }
  return (
    <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <p>{dataFailureMessage(query.error)}</p>
      {canRetry(query.error) && (
        <Button
          variant="secondary"
          onClick={() => {
            void query.refetch();
          }}
        >
          Tentar novamente
        </Button>
      )}
    </div>
  );
}
