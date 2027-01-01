import { HttpError, NetworkError, TimeoutError } from '../../../../lib/http';

/** The bytes of part `n` (from 1) of a file cut in parts of `partSize` (reading 13: every part but the last has it). */
export function partBytes(file: Blob, partSize: number, part: number): Blob {
  const start = (part - 1) * partSize;
  return file.slice(start, Math.min(start + partSize, file.size), 'application/octet-stream');
}

/** How many parts of `partSize` a file of `size` bytes has. */
export function partCountOf(size: number, partSize: number): number {
  return Math.max(1, Math.ceil(size / partSize));
}

/** A failure that may pass when the same part is sent again: no answer, a timeout, a 429 or a 5xx. */
export function isRetryable(error: unknown): boolean {
  if (error instanceof NetworkError || error instanceof TimeoutError) {
    return true;
  }
  return error instanceof HttpError && (error.status === 429 || error.status >= 500);
}

export interface SendPartsOptions {
  readonly file: Blob;
  readonly partSize: number;
  readonly partCount: number;
  /** The first part to send: 1, or the one after the last that arrived before a reload. */
  readonly firstPart: number;
  readonly send: (part: number, bytes: Blob, signal: AbortSignal) => Promise<unknown>;
  /** Called after each part arrives, with its number. */
  readonly onPart: (part: number) => void;
  readonly signal: AbortSignal;
  /** Tries of a failed part after the first, each alone (the parts before it stay sent). */
  readonly retries?: number;
  /** Waits before a retry; injected so the tests need no timers. */
  readonly wait?: (ms: number, signal: AbortSignal) => Promise<void>;
}

export const defaultPartRetries = 4;

/** 1 s, 2 s, 4 s, 8 s… capped at 15 s. */
export function retryDelayMs(attempt: number): number {
  return Math.min(15_000, 1000 * 2 ** attempt);
}

export function waitFor(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason instanceof Error ? signal.reason : new Error('Aborted'));
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason instanceof Error ? signal.reason : new Error('Aborted'));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Sends the parts from `firstPart` to `partCount`, one after the other, each with exactly its
 * size. A part that fails with a retryable error is sent again alone, up to `retries` times with
 * a growing wait; any other failure, or the last retry's, is thrown, leaving the parts before it
 * sent, so the upload can go on from that part.
 */
export async function sendParts({
  file,
  partSize,
  partCount,
  firstPart,
  send,
  onPart,
  signal,
  retries = defaultPartRetries,
  wait = waitFor,
}: SendPartsOptions): Promise<void> {
  if (partCountOf(file.size, partSize) !== partCount) {
    throw new Error(`A file of ${String(file.size)} bytes is not ${String(partCount)} parts of ${String(partSize)}`);
  }
  for (let part = Math.max(1, firstPart); part <= partCount; part += 1) {
    const bytes = partBytes(file, partSize, part);
    for (let attempt = 0; ; attempt += 1) {
      try {
        await send(part, bytes, signal);
        break;
      } catch (error) {
        if (signal.aborted || attempt >= retries || !isRetryable(error)) {
          throw error;
        }
        await wait(retryDelayMs(attempt), signal);
      }
    }
    onPart(part);
  }
}
