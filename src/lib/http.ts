import { isRecord } from './json';
import { currentSessionLink } from './session';

/** A request still unanswered after this long fails, so no section loads forever. */
export const requestTimeoutMs = 10_000;

/**
 * The `error` of `contracts/auth/v1/password-change-required.json`. The app tells this 403 from
 * any other by the exact string (`contracts/admin/v1/README.md`, «Shared»).
 */
export const passwordChangeRequiredError = 'A password change is required.';

export class HttpError extends Error {
  override readonly name = 'HttpError';
  readonly status: number;

  /** `message` is the contract's `{ error }` text: for logs and for telling answers apart, never for the screen. */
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

/** Whether `error` is the contract answer with this status and this exact `error` string. */
export function isContractError(error: unknown, status: number, text: string): boolean {
  return error instanceof HttpError && error.status === status && error.message === text;
}

/** The API is og-lab-be on the app's own origin (the dev proxy forwards it); the token never goes elsewhere. */
function apiOrigin(): string {
  return window.location.origin;
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface RequestOptions<T> {
  /** Sent as JSON; without it a write carries no body, still with the JSON content type. */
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
export async function requestJson<T>(method: HttpMethod, path: string, options: RequestOptions<T>): Promise<T> {
  const { signal, parse, timeoutMs = requestTimeoutMs } = options;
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

    const response = await send(method, url, path, { token, body: options.body }, controller.signal);

    if (response.ok) {
      const data: unknown = response.status === 202 || response.status === 204 ? null : await response.json();
      return parse(data);
    }

    const message = await readErrorMessage(response);

    if (response.status === 401) {
      session.reportUnauthorized(token);
    } else if (response.status === 403 && message === passwordChangeRequiredError) {
      session.reportPasswordChangeRequired();
    }
    throw new HttpError(response.status, message);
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
}

async function send(
  method: HttpMethod,
  url: URL,
  path: string,
  { token, body }: Outgoing,
  signal: AbortSignal,
): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json', Authorization: `Bearer ${token}` };

  if (method !== 'GET') {
    headers['Content-Type'] = 'application/json';
  }
  try {
    return await fetch(url, {
      method,
      headers,
      body: body === undefined ? null : JSON.stringify(body),
      credentials: 'same-origin',
      cache: 'no-store',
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
