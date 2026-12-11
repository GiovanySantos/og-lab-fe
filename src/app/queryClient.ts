import { type DefaultOptions, QueryClient } from '@tanstack/react-query';

import { HttpError, NetworkError } from '../lib/httpErrors';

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

export function createQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: queryDefaults, mutations: mutationDefaults } });
}
