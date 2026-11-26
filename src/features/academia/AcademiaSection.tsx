import { useId, useRef, type ReactNode } from 'react';

import { ErrorMessage } from '../../components/QueryStates';

/** The part of a TanStack Query result a section reads. */
export interface SectionQuery<T> {
  readonly data: readonly T[] | undefined;
  readonly isError: boolean;
  readonly isFetching: boolean;
  readonly refetch: () => Promise<unknown>;
}

export interface SectionMessages {
  readonly loading: string;
  /** Read by screen readers only, once the list is on screen. */
  readonly loaded: string;
  readonly empty: string;
  readonly error: string;
}

interface AcademiaSectionProps<T> {
  readonly title: string;
  readonly messages: SectionMessages;
  readonly query: SectionQuery<T>;
  readonly children: (items: readonly T[]) => ReactNode;
}

/**
 * A titled section that loads its list on its own, with loading, empty and error
 * states (ESTADO-01 to ESTADO-03). The status region exists from the first render
 * and only its text changes, so screen readers announce every change.
 */
export function AcademiaSection<T>({ title, messages, query, children }: AcademiaSectionProps<T>) {
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const items = query.data;
  const failed = items === undefined && query.isError && !query.isFetching;
  const loading = items === undefined && !failed;
  const listShown = items !== undefined && items.length > 0;

  const retry = () => {
    // The error panel unmounts during the refetch: focus moves first, so it never drops to <body>.
    headingRef.current?.focus();
    void query.refetch();
  };

  let statusText = messages.loading;
  let content: ReactNode = null;

  if (items !== undefined) {
    statusText = items.length === 0 ? messages.empty : messages.loaded;
    content = items.length === 0 ? null : children(items);
  } else if (failed) {
    statusText = '';
    content = <ErrorMessage onRetry={retry}>{messages.error}</ErrorMessage>;
  }

  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} ref={headingRef} tabIndex={-1} className="text-section font-semibold">
        {title}
      </h2>
      {/* While loading, the body keeps about one row of cards so the next section does not jump. */}
      <div className={loading ? 'mt-4 min-h-64' : 'mt-4'}>
        <p role="status" className={listShown ? 'sr-only' : 'text-green-gray'}>
          {statusText}
        </p>
        {content}
      </div>
    </section>
  );
}
