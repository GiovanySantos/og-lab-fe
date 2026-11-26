import { type DefaultOptions, QueryClient } from '@tanstack/react-query';

import { HttpError, NetworkError } from '../lib/http';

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

export function createQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: queryDefaults } });
}
