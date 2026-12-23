import { MutationObserver, QueryClient, onlineManager } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { errorToastDetails, failedTitle, fallbackDelayMs, subscribeErrorToast } from '../components/errorToast';
import { ContractError } from '../features/academia/api/academyContract';
import { HttpError, NetworkError, NoSessionError, TimeoutError } from '../lib/http';
import { createQueryClient, queryDefaults, shouldRetry } from './queryClient';

describe('shouldRetry', () => {
  it.each([
    ['a request with no response', new NetworkError('offline'), true],
    ['a 5xx response', new HttpError(503, 'Down'), true],
    ['a 4xx response', new HttpError(404, 'Not found'), false],
    ['a body outside the contract', new ContractError('courses: expected an array'), false],
    ['a timeout', new TimeoutError('no response'), false],
    ['no session', new NoSessionError('request not sent'), false],
    ['a 401 response', new HttpError(401, 'Missing or invalid access token.'), false],
    ['an unexpected error', new Error('bug'), false],
  ])('after %s: retries once = %s', (_case, error, retriesOnce) => {
    expect(shouldRetry(0, error)).toBe(retriesOnce);
    expect(shouldRetry(1, error)).toBe(false);
  });
});

describe('queryDefaults', () => {
  afterEach(() => {
    onlineManager.setOnline(true);
  });

  it('lets a query fail while the browser reports offline instead of pausing it', async () => {
    onlineManager.setOnline(false);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { ...queryDefaults, retry: false } },
    });

    await expect(
      queryClient.query({
        queryKey: ['offline'],
        queryFn: () => Promise.reject(new NetworkError('offline')),
      }),
    ).rejects.toBeInstanceOf(NetworkError);
  });
});

describe('createQueryClient', () => {
  afterEach(() => {
    onlineManager.setOnline(true);
  });

  it('sends a mutation while the browser reports offline, so it fails instead of pausing', async () => {
    onlineManager.setOnline(false);
    const observer = new MutationObserver(createQueryClient(), {
      mutationFn: () => Promise.reject(new NetworkError('offline')),
    });
    // A paused mutation never settles: this sentinel ends the race at once instead of the test timeout.
    let unsubscribe = () => {};
    const paused = new Promise<'paused'>((resolve) => {
      unsubscribe = observer.subscribe((result) => {
        if (result.isPaused) {
          resolve('paused');
        }
      });
    });

    try {
      const outcome = await Promise.race([observer.mutate().catch((error: unknown) => error), paused]);
      expect(outcome).toBeInstanceOf(NetworkError);
    } finally {
      unsubscribe();
    }
  });
});

describe('the error toast of a failed write', () => {
  it('shows what kind of failure it was', async () => {
    const listener = vi.fn();
    const stop = subscribeErrorToast(listener);
    const observer = new MutationObserver(createQueryClient(), {
      mutationFn: () => Promise.reject(new HttpError(500, 'boom')),
    });

    try {
      await observer.mutate().catch(() => undefined);
      await new Promise((resolve) => setTimeout(resolve, fallbackDelayMs));
      expect(listener).toHaveBeenCalledWith({ title: failedTitle, detail: errorToastDetails.server });
    } finally {
      stop();
    }
  });

  it('stays away from a write that opts out', async () => {
    const listener = vi.fn();
    const stop = subscribeErrorToast(listener);
    const observer = new MutationObserver(createQueryClient(), {
      mutationFn: () => Promise.reject(new NetworkError('offline')),
      meta: { errorToast: false },
    });

    try {
      await observer.mutate().catch(() => undefined);
      await new Promise((resolve) => setTimeout(resolve, fallbackDelayMs));
      expect(listener).not.toHaveBeenCalled();
    } finally {
      stop();
    }
  });
});
