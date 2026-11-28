import { isRecord } from './json';
import { currentSessionLink } from './session';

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

/** There is no session, so the request was not sent. */
export class NoSessionError extends Error {
  override readonly name = 'NoSessionError';
}

/** The API is the app's own until a server exists; the access token never goes anywhere else. */
function apiOrigin(): string {
  return window.location.origin;
}

type JsonMethod = 'GET' | 'POST';

/**
 * GETs a JSON endpoint of the app's own API with the session's access token and validates
 * the body with `parse`. A non-2xx response throws `HttpError` carrying the contract's
 * `{ error }` text, which is meant for logs, never for the screen; a 401 is also reported to
 * the session. The request is aborted by `signal` (TanStack Query's cancellation) or after
 * `timeoutMs`, whichever comes first, and the timeout covers getting the token too.
 */
export function getJson<T>(
  path: string,
  parse: (data: unknown) => T,
  signal: AbortSignal,
  timeoutMs: number = requestTimeoutMs,
): Promise<T> {
  return requestJson('GET', path, parse, signal, timeoutMs);
}

/**
 * POSTs to a JSON endpoint of the app's own API, with no body, under the same rules as
 * `getJson`: the same origin only, the session's Bearer, a 401 reported to the session, the
 * body validated by `parse`, and `signal` or `timeoutMs` aborting it. It is never retried here.
 */
export function postJson<T>(
  path: string,
  parse: (data: unknown) => T,
  signal: AbortSignal,
  timeoutMs: number = requestTimeoutMs,
): Promise<T> {
  return requestJson('POST', path, parse, signal, timeoutMs);
}

async function requestJson<T>(
  method: JsonMethod,
  path: string,
  parse: (data: unknown) => T,
  signal: AbortSignal,
  timeoutMs: number,
): Promise<T> {
  const url = new URL(path, window.location.origin);

  if (url.origin !== apiOrigin()) {
    throw new Error(`${path}: not the API origin, so the request is not sent`);
  }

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
    const session = currentSessionLink();
    const token =
      session === null ? null : await untilAborted(session.getAccessToken(), controller.signal);

    if (session === null || token === null) {
      throw new NoSessionError(`${path}: no session, request not sent`);
    }

    const response = await send(method, url, path, token, controller.signal);

    if (response.status === 401) {
      session.reportUnauthorized(token);
    }
    if (!response.ok) {
      throw new HttpError(response.status, await readErrorMessage(response));
    }

    const data: unknown = await response.json();
    return parse(data);
  } catch (error) {
    // An abort, by the timer or by the caller, wins over whatever it interrupted.
    const reason: unknown = controller.signal.aborted ? controller.signal.reason : error;
    throw reason;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', forwardAbort);
  }
}

/** Settles like `promise`, or rejects as soon as `signal` aborts. */
function untilAborted<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(new Error('Aborted while waiting for the access token'));
    };

    if (signal.aborted) {
      onAbort();
      return;
    }
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort);
        reject(error instanceof Error ? error : new Error('Access token unavailable'));
      },
    );
  });
}

async function send(
  method: JsonMethod,
  url: URL,
  path: string,
  token: string,
  signal: AbortSignal,
): Promise<Response> {
  try {
    return await fetch(url, {
      method,
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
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
