import { type DefaultOptions, MutationCache, QueryClient } from '@tanstack/react-query';

import { errorToastDetail, failedTitle, showFallbackErrorToast } from '../components/errorToast';
import { HttpError, NetworkError } from '../lib/httpErrors';

declare module '@tanstack/react-query' {
  interface Register {
    mutationMeta: {
      /** `false` keeps a failed write out of the error toast, for an action that is not a form's (the live class join). */
      readonly errorToast?: false;
    };
  }
}

const maxRetries = 1;

/**
 * Retries once, and only a failure that may pass on its own: no response at all
 * or a 5xx. A 4xx, a body outside the contract or a timeout fails at once, so a
 * section reaches its error state within the request timeout.
 */
export function shouldRetry(failureCount: number, error: Error): boolean {
  if (failureCount >= maxRetries) {
    return false;
  }
  return error instanceof NetworkError || (error instanceof HttpError && error.status >= 500);
}

export const queryDefaults = {
  retry: shouldRetry,
  // The API is the app's own, so it is tried even when the browser reports
  // offline: the query then fails into the error state instead of pausing forever.
  networkMode: 'always',
} satisfies DefaultOptions['queries'];

export const mutationDefaults = {
  // As with the queries: the default 'online' mode would pause a staff write before its request
  // timeout starts, leaving its dialog pending, with «Cancelar» and Escape blocked, until the
  // browser is back online. Sent anyway, it fails at once into its error message, and nothing
  // is resent when the connection returns.
  networkMode: 'always',
} satisfies DefaultOptions['mutations'];

/**
 * Every failed write shows the error toast in the middle of the window (owner, 2026-12-21:
 * a failed save was easy to miss), unless the mutation opts out with `meta: { errorToast: false }`.
 * This one only names the kind of failure, and waits a moment: the form's own message, when it
 * shows, takes its place with the precise reason (`useErrorToast`). A failed read keeps its
 * section's own error state.
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        if (mutation.meta?.errorToast !== false) {
          showFallbackErrorToast({ title: failedTitle, detail: errorToastDetail(error) });
        }
      },
    }),
    defaultOptions: { queries: queryDefaults, mutations: mutationDefaults },
  });
}
