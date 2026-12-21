import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { HttpError, NetworkError, NoSessionError, TimeoutError } from '../lib/httpErrors';
import {
  errorToastDetail,
  errorToastDetails,
  failedTitle,
  fallbackDelayMs,
  fieldTitle,
  showErrorToast,
  showFallbackErrorToast,
  subscribeErrorToast,
  useErrorToast,
} from './errorToast';

const content = { title: failedTitle, detail: 'Uma falha.' };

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

describe('fieldTitle', () => {
  it('names the field, or the form when the field has no name', () => {
    expect(fieldTitle('Nome do diário')).toBe('Confira o campo «Nome do diário».');
    expect(fieldTitle(undefined)).toBe('Confira o formulário.');
    expect(fieldTitle('')).toBe('Confira o formulário.');
  });
});

describe('showErrorToast', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('reaches every listener until it stops listening', () => {
    const listener = vi.fn();
    const stop = subscribeErrorToast(listener);

    showErrorToast(content);
    stop();
    showErrorToast({ title: failedTitle, detail: 'Outra falha.' });

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(content);
  });

  it('shows the generic toast of a failed write after a moment', () => {
    vi.useFakeTimers();
    const listener = vi.fn();
    const stop = subscribeErrorToast(listener);

    showFallbackErrorToast(content);
    expect(listener).not.toHaveBeenCalled();
    vi.advanceTimersByTime(fallbackDelayMs);
    stop();

    expect(listener).toHaveBeenCalledWith(content);
  });

  it('drops the generic toast when the form says precisely what failed', () => {
    vi.useFakeTimers();
    const listener = vi.fn();
    const stop = subscribeErrorToast(listener);
    const precise = { title: failedTitle, detail: 'Esse @apelido já está em uso.' };

    showFallbackErrorToast(content);
    showErrorToast(precise);
    vi.advanceTimersByTime(fallbackDelayMs);
    stop();

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(precise);
  });
});

describe('useErrorToast', () => {
  it('shows each new message, and nothing while there is none', () => {
    const listener = vi.fn();
    const stop = subscribeErrorToast(listener);
    const initialProps: { message: string | undefined } = { message: undefined };
    const { rerender } = renderHook(
      ({ message }: { message: string | undefined }) => {
        useErrorToast(message);
      },
      { initialProps },
    );

    rerender({ message: '' });
    expect(listener).not.toHaveBeenCalled();
    rerender({ message: 'Uma falha.' });
    rerender({ message: 'Uma falha.' });
    stop();

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(content);
  });
});
