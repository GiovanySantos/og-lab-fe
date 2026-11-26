import { isRecord } from './json';

export class HttpError extends Error {
  override readonly name = 'HttpError';
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/**
 * GETs a JSON endpoint of the app's own API and validates the body with `parse`.
 * A non-2xx response throws `HttpError` carrying the contract's `{ error }` text,
 * which is meant for logs, never for the screen.
 */
export async function getJson<T>(
  path: string,
  parse: (data: unknown) => T,
  signal: AbortSignal,
): Promise<T> {
  const response = await fetch(new URL(path, window.location.origin), {
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new HttpError(response.status, await readErrorMessage(response));
  }

  const data: unknown = await response.json();
  return parse(data);
}

async function readErrorMessage(response: Response): Promise<string> {
  const body: unknown = await response.json().catch(() => null);

  if (isRecord(body) && typeof body['error'] === 'string') {
    return body['error'];
  }
  return `HTTP ${String(response.status)}`;
}
