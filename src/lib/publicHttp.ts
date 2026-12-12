import { HttpError, NetworkError, TimeoutError, readErrorMessage, requestTimeoutMs } from './httpErrors';

/**
 * The only backend paths a page without a session may call: the read-only public routes of
 * `contracts/diaries/v1/` («Public diaries»). Anything else is refused before it is sent.
 */
const publicApiPath = /^\/diaries\/public(?:\/[^/?#]+(?:\/(?:messages|changes))?)?(?:\?[^#]*)?$/;

export function isPublicApiPath(path: string): boolean {
  return publicApiPath.test(path);
}

/**
 * A `GET` to a public route of og-lab-be on the app's own origin, for the pages a visitor reads
 * without signing in (`/public/diaries`). Unlike the members' `requestJson` (`http.ts`), it never
 * asks for a session or a token: it sends no `Authorization` header and no cookie
 * (`credentials: 'omit'`), follows no redirect and keeps nothing in the HTTP cache. The answer
 * is validated by `parse`; a non-2xx answer throws `HttpError` with the contract's `{ error }`
 * text, never shown. It is aborted by `signal` or after `timeoutMs`, and never retried here.
 */
export async function getPublicJson<T>(
  path: string,
  parse: (data: unknown) => T,
  signal: AbortSignal,
  timeoutMs: number = requestTimeoutMs,
): Promise<T> {
  const url = new URL(path, window.location.origin);

  if (url.origin !== window.location.origin || !isPublicApiPath(`${url.pathname}${url.search}`)) {
    throw new Error(`${path}: not a public route of the app's own API, so the request is not sent`);
  }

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
    let response: Response;

    try {
      response = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        credentials: 'omit',
        mode: 'same-origin',
        redirect: 'error',
        cache: 'no-store',
        signal: controller.signal,
      });
    } catch (error) {
      if (controller.signal.aborted) {
        throw error;
      }
      throw new NetworkError(`${path}: request failed`, { cause: error });
    }

    if (response.ok) {
      return parse(await response.json());
    }
    throw new HttpError(response.status, await readErrorMessage(response));
  } catch (error) {
    // An abort, by the timer or by the caller, wins over whatever it interrupted.
    const reason: unknown = controller.signal.aborted ? controller.signal.reason : error;
    throw reason;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', forwardAbort);
  }
}
