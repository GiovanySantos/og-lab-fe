import { NetworkError, TimeoutError } from '../../lib/http';

/** A session route's answer: its status and its JSON body, or `null` for a 204 or an unreadable body. */
export interface SessionAnswer {
  readonly status: number;
  readonly data: unknown;
}

/**
 * One `POST` to a session route on the app's own origin, as `contracts/session/v1/` asks: a
 * JSON body, the browser's own cookie and `Origin`, and the Bearer only where given. The
 * timeout covers reading the body too. Throws `TimeoutError` or `NetworkError` when no answer
 * comes.
 */
export async function sessionRequest(
  path: string,
  body: unknown,
  token: string | null,
  timeoutMs: number,
): Promise<SessionAnswer> {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new TimeoutError(`${path}: no response after ${String(timeoutMs)} ms`));
  }, timeoutMs);
  const headers: Record<string, string> = { Accept: 'application/json', 'Content-Type': 'application/json' };

  if (token !== null) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  try {
    const response = await fetch(new URL(path, window.location.origin), {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      credentials: 'same-origin',
      cache: 'no-store',
      signal: controller.signal,
    });
    const data: unknown = response.status === 204 ? null : await response.json().catch(() => null);

    return { status: response.status, data };
  } catch (error) {
    if (controller.signal.aborted) {
      throw controller.signal.reason;
    }
    throw new NetworkError(`${path}: request failed`, { cause: error });
  } finally {
    clearTimeout(timer);
  }
}
