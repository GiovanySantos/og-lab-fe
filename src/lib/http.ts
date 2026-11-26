import { isRecord } from './json';

/** A request still unanswered after this long fails, so no section loads forever. */
export const requestTimeoutMs = 10_000;

export class HttpError extends Error {
  override readonly name = 'HttpError';
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** The request got no response at all: offline, DNS failure, refused connection. */
export class NetworkError extends Error {
  override readonly name = 'NetworkError';
}

export class TimeoutError extends Error {
  override readonly name = 'TimeoutError';
}

/**
 * GETs a JSON endpoint of the app's own API and validates the body with `parse`.
 * A non-2xx response throws `HttpError` carrying the contract's `{ error }` text,
 * which is meant for logs, never for the screen. The request is aborted by
 * `signal` (TanStack Query's cancellation) or after `timeoutMs`, whichever comes first.
 */
export async function getJson<T>(
  path: string,
  parse: (data: unknown) => T,
  signal: AbortSignal,
  timeoutMs: number = requestTimeoutMs,
): Promise<T> {
  // One controller fed by both sources; AbortSignal.any is avoided for older browsers.
  const controller = new AbortController();
  const forwardAbort = () => {
    controller.abort(signal.reason);
  };
  const timer = setTimeout(() => {
    controller.abort(new TimeoutError(`${path}: no response after ${String(timeoutMs)} ms`));
  }, timeoutMs);

  if (signal.aborted) {
    forwardAbort();
  } else {
    signal.addEventListener('abort', forwardAbort, { once: true });
  }

  try {
    const response = await send(path, controller.signal);

    if (!response.ok) {
      throw new HttpError(response.status, await readErrorMessage(response));
    }

    const data: unknown = await response.json();
    return parse(data);
  } catch (error) {
    const reason: unknown = controller.signal.reason;
    throw reason instanceof TimeoutError ? reason : error;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', forwardAbort);
  }
}

async function send(path: string, signal: AbortSignal): Promise<Response> {
  try {
    return await fetch(new URL(path, window.location.origin), {
      headers: { Accept: 'application/json' },
      signal,
    });
  } catch (error) {
    if (signal.aborted) {
      throw error;
    }
    throw new NetworkError(`${path}: request failed`, { cause: error });
  }
}

async function readErrorMessage(response: Response): Promise<string> {
  const body: unknown = await response.json().catch(() => null);

  if (isRecord(body) && typeof body['error'] === 'string') {
    return body['error'];
  }
  return `HTTP ${String(response.status)}`;
}
