import { describe, expect, it, vi } from 'vitest';

import { HttpError, NetworkError, NoSessionError, TimeoutError } from '../lib/httpErrors';
import { errorToastDetail, errorToastDetails, showErrorToast, subscribeErrorToast } from './errorToast';

describe('errorToastDetail', () => {
  it.each([
    ['no response', new NetworkError('offline'), errorToastDetails.network],
    ['a timeout', new TimeoutError('slow'), errorToastDetails.network],
    ['no session', new NoSessionError('none'), errorToastDetails.session],
    ['a 5xx', new HttpError(503, 'unavailable'), errorToastDetails.server],
    ['a 4xx', new HttpError(409, 'nickname-taken'), errorToastDetails.refused],
    ['an answer outside the contract', new Error('bad body'), errorToastDetails.refused],
  ])('names %s', (_name, error, detail) => {
    expect(errorToastDetail(error)).toBe(detail);
  });
});

describe('showErrorToast', () => {
  it('reaches every listener until it stops listening', () => {
    const listener = vi.fn();
    const stop = subscribeErrorToast(listener);

    showErrorToast('Uma falha.');
    stop();
    showErrorToast('Outra falha.');

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith('Uma falha.');
  });
});
