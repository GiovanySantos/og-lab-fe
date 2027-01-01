import { describe, expect, it, vi } from 'vitest';

import { HttpError, NetworkError, TimeoutError } from '../../../../lib/http';
import { isRetryable, partBytes, partCountOf, retryDelayMs, sendParts, waitFor } from './uploadParts';

const file = new Blob([new Uint8Array(25)]);
const noWait = (ms: number) => Promise.resolve(ms).then(() => undefined);

describe('the part upload', () => {
  it('cuts parts of exactly their size, the last one the rest, as octet streams', () => {
    expect(partBytes(file, 10, 1).size).toBe(10);
    expect(partBytes(file, 10, 3).size).toBe(5);
    expect(partBytes(file, 10, 3).type).toBe('application/octet-stream');
    expect(partCountOf(25, 10)).toBe(3);
    expect(partCountOf(0, 10)).toBe(1);
  });

  it('retries only what may pass on its own', () => {
    expect(isRetryable(new NetworkError('x'))).toBe(true);
    expect(isRetryable(new TimeoutError('x'))).toBe(true);
    expect(isRetryable(new HttpError(503, 'x'))).toBe(true);
    expect(isRetryable(new HttpError(429, 'x'))).toBe(true);
    expect(isRetryable(new HttpError(400, 'x'))).toBe(false);
    expect(isRetryable(new Error('x'))).toBe(false);
    expect([0, 1, 2, 3, 4, 5].map(retryDelayMs)).toEqual([1000, 2000, 4000, 8000, 15_000, 15_000]);
  });

  it('sends every part in order and reports each', async () => {
    const send = vi.fn((part: number) => Promise.resolve(part));
    const onPart = vi.fn((part: number) => part);
    await sendParts({ file, partSize: 10, partCount: 3, firstPart: 1, send, onPart, signal: new AbortController().signal, wait: noWait });
    expect(send.mock.calls.map(([part]) => part)).toEqual([1, 2, 3]);
    expect(onPart.mock.calls.map(([part]) => part)).toEqual([1, 2, 3]);
  });

  it('resumes from the part after the last that arrived', async () => {
    const send = vi.fn((part: number) => Promise.resolve(part));
    await sendParts({ file, partSize: 10, partCount: 3, firstPart: 3, send, onPart: vi.fn(), signal: new AbortController().signal, wait: noWait });
    expect(send.mock.calls.map(([part]) => part)).toEqual([3]);
  });

  it('sends a failed part again alone, waiting longer each time', async () => {
    const wait = vi.fn(noWait);
    let failures = 2;
    const send = vi.fn((part: number) => {
      if (part === 2 && failures > 0) {
        failures -= 1;
        return Promise.reject(new HttpError(503, 'down'));
      }
      return Promise.resolve();
    });
    await sendParts({ file, partSize: 10, partCount: 3, firstPart: 1, send, onPart: vi.fn(), signal: new AbortController().signal, wait });
    expect(send.mock.calls.map(([part]) => part)).toEqual([1, 2, 2, 2, 3]);
    expect(wait.mock.calls.map(([ms]) => ms)).toEqual([1000, 2000]);
  });

  it('gives up after the last retry, or at once on a refusal, leaving the parts before it sent', async () => {
    const onPart = vi.fn();
    const down = vi.fn(() => Promise.reject(new NetworkError('offline')));
    await expect(
      sendParts({ file, partSize: 10, partCount: 3, firstPart: 1, send: down, onPart, signal: new AbortController().signal, retries: 2, wait: noWait }),
    ).rejects.toBeInstanceOf(NetworkError);
    expect(down).toHaveBeenCalledTimes(3);

    const refused = vi.fn(() => Promise.reject(new HttpError(409, 'closed')));
    await expect(
      sendParts({ file, partSize: 10, partCount: 3, firstPart: 1, send: refused, onPart, signal: new AbortController().signal, wait: noWait }),
    ).rejects.toBeInstanceOf(HttpError);
    expect(refused).toHaveBeenCalledTimes(1);
  });

  it('stops retrying once aborted', async () => {
    const controller = new AbortController();
    const send = vi.fn(() => {
      controller.abort();
      return Promise.reject(new NetworkError('offline'));
    });
    await expect(
      sendParts({ file, partSize: 10, partCount: 3, firstPart: 1, send, onPart: vi.fn(), signal: controller.signal, wait: noWait }),
    ).rejects.toBeInstanceOf(NetworkError);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('refuses a reservation whose part count does not fit the file', async () => {
    await expect(
      sendParts({ file, partSize: 10, partCount: 2, firstPart: 1, send: vi.fn(), onPart: vi.fn(), signal: new AbortController().signal }),
    ).rejects.toThrow('is not 2 parts');
  });

  it('waits, and stops waiting when aborted', async () => {
    vi.useFakeTimers();
    try {
      const done = waitFor(1000, new AbortController().signal);
      vi.advanceTimersByTime(1000);
      await expect(done).resolves.toBeUndefined();

      const controller = new AbortController();
      const waiting = waitFor(1000, controller.signal);
      controller.abort(new Error('stop'));
      await expect(waiting).rejects.toThrow('stop');

      const gone = new AbortController();
      gone.abort('not an error');
      await expect(waitFor(1000, gone.signal)).rejects.toThrow('Aborted');

      const later = new AbortController();
      const pending = waitFor(1000, later.signal);
      later.abort('not an error');
      await expect(pending).rejects.toThrow('Aborted');
    } finally {
      vi.useRealTimers();
    }
  });
});
