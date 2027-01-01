/*
 * The errors a request to og-lab-be can end in, apart from the request code itself, so the
 * public pages' client (`publicHttp.ts`) and the query defaults can tell them apart without
 * loading the members' client, which carries the session (`http.ts`).
 */

import { isRecord } from './json';

/** A request still unanswered after this long fails, so no section loads forever. */
export const requestTimeoutMs = 10_000;

export class HttpError extends Error {
  override readonly name = 'HttpError';
  readonly status: number;
  /**
   * The refusal's whole JSON body, or `null`, for the rare contract error that carries more than
   * `error`, such as academy v1's `video-invalid.json` and its `reason`.
   */
  readonly body: unknown;

  /** `message` is the contract's `{ error }` text: for logs and for telling answers apart, never for the screen. */
  constructor(status: number, message: string, body: unknown = null) {
    super(message);
    this.status = status;
    this.body = body;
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


/** The contract's `{ error }` text of a refusal, or `HTTP <status>` when it sent none. */
export async function readErrorMessage(response: Response): Promise<string> {
  return (await readErrorBody(response)).message;
}

/** `readErrorMessage`'s text, with the JSON body it came from (`null` when there was none). */
export async function readErrorBody(response: Response): Promise<{ readonly message: string; readonly body: unknown }> {
  const body: unknown = await response.json().catch(() => null);

  if (isRecord(body) && typeof body['error'] === 'string') {
    return { message: body['error'], body };
  }
  return { message: `HTTP ${String(response.status)}`, body };
}
