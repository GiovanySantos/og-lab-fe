import { HttpError, NetworkError, NoSessionError, TimeoutError, readErrorBody, requestTimeoutMs } from './httpErrors';
import { currentSessionLink } from './session';

export { HttpError, NetworkError, NoSessionError, TimeoutError, isContractError, requestTimeoutMs } from './httpErrors';

/**
 * The `error` of `contracts/auth/v1/password-change-required.json`. The app tells this 403 from
 * any other by the exact string (`contracts/admin/v1/README.md`, «Shared»).
 */
export const passwordChangeRequiredError = 'A password change is required.';

/** The API is og-lab-be on the app's own origin (the dev proxy forwards it); the token never goes elsewhere. */
function apiOrigin(): string {
  return window.location.origin;
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface RequestOptions<T> {
  /**
   * Sent as JSON; without it a write carries no body, still with the JSON content type. A
   * `Blob` is sent as its own bytes, with its own type as `Content-Type` (media v1's upload).
   */
  readonly body?: unknown;
  /** Validates the body; a 202 or a 204 passes `null`. */
  readonly parse: (data: unknown) => T;
  readonly signal: AbortSignal;
  readonly timeoutMs?: number | undefined;
}

/**
 * Sends a request to a JSON endpoint of the app's own API with the session's access token and
 * validates the answer with `parse`. Every method but GET sends `Content-Type:
 * application/json`, a DELETE without a body included, since the backend refuses a write
 * without it (spec E2). A non-2xx answer throws `HttpError` carrying the contract's
 * `{ error }` text, meant for logs, never for the screen; a 401 is reported to the session,
 * and so is the 403 of a pending password change. The request is aborted by `signal`
 * (TanStack Query's cancellation) or after `timeoutMs`, whichever comes first, and the timeout
 * covers getting the token too. It is never retried here.
 */
export function requestJson<T>(method: HttpMethod, path: string, options: RequestOptions<T>): Promise<T> {
  const { parse } = options;
  return authorizedRequest(method, path, options, async (response) => {
    const data: unknown = response.status === 202 || response.status === 204 ? null : await response.json();
    return parse(data);
  });
}

/**
 * A GET of bytes from the app's own API, such as an image of media v1, with the same token,
 * errors, abort and timeout as `requestJson`. The browser's own cache applies: an image's
 * bytes never change under its id.
 */
export function getBlob(path: string, signal: AbortSignal, timeoutMs: number = requestTimeoutMs): Promise<Blob> {
  return authorizedRequest(
    'GET',
    path,
    { parse: () => null, signal, timeoutMs, accept: '*/*', cache: 'default' },
    (response) => response.blob(),
  );
}

interface AuthorizedOptions<T> extends RequestOptions<T> {
  readonly accept?: string;
  readonly cache?: RequestCache;
}

async function authorizedRequest<T, R>(
  method: HttpMethod,
  path: string,
  options: AuthorizedOptions<T>,
  read: (response: Response) => Promise<R>,
): Promise<R> {
  const { signal, timeoutMs = requestTimeoutMs } = options;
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

    const response = await send(
      method,
      url,
      path,
      { token, body: options.body, accept: options.accept ?? 'application/json', cache: options.cache ?? 'no-store' },
      controller.signal,
    );

    if (response.ok) {
      return await read(response);
    }

    const { message, body } = await readErrorBody(response);

    if (response.status === 401) {
      session.reportUnauthorized(token);
    } else if (response.status === 403 && message === passwordChangeRequiredError) {
      session.reportPasswordChangeRequired();
    }
    throw new HttpError(response.status, message, body);
  } catch (error) {
    // An abort, by the timer or by the caller, wins over whatever it interrupted.
    const reason: unknown = controller.signal.aborted ? controller.signal.reason : error;
    throw reason;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', forwardAbort);
  }
}

/** `requestJson('GET', …)`, for the queries. */
export function getJson<T>(
  path: string,
  parse: (data: unknown) => T,
  signal: AbortSignal,
  timeoutMs: number = requestTimeoutMs,
): Promise<T> {
  return requestJson('GET', path, { parse, signal, timeoutMs });
}

/** `requestJson('POST', …)` without a body, such as the live class join. */
export function postJson<T>(
  path: string,
  parse: (data: unknown) => T,
  signal: AbortSignal,
  timeoutMs: number = requestTimeoutMs,
): Promise<T> {
  return requestJson('POST', path, { parse, signal, timeoutMs });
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

interface Outgoing {
  readonly token: string;
  readonly body: unknown;
  readonly accept: string;
  readonly cache: RequestCache;
}

async function send(
  method: HttpMethod,
  url: URL,
  path: string,
  { token, body, accept, cache }: Outgoing,
  signal: AbortSignal,
): Promise<Response> {
  const headers: Record<string, string> = { Accept: accept, Authorization: `Bearer ${token}` };

  if (method !== 'GET') {
    headers['Content-Type'] = body instanceof Blob ? body.type : 'application/json';
  }
  try {
    return await fetch(url, {
      method,
      headers,
      body: body === undefined ? null : body instanceof Blob ? body : JSON.stringify(body),
      credentials: 'same-origin',
      cache,
      signal,
    });
  } catch (error) {
    if (signal.aborted) {
      throw error;
    }
    throw new NetworkError(`${path}: request failed`, { cause: error });
  }
}
