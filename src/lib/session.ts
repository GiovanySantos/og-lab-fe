/** The HTTP layer's only view of the session; `lib` never imports a feature. */
export interface SessionLink {
  /**
   * Current access token, refreshed when near expiry. Null without a session, and null at once
   * after a sign-out starts. Throws `NetworkError` when the token has really expired and a
   * refresh cannot happen now. It may take as long as the auth library's refresh backoff, so
   * callers bound it with their own timeout.
   */
  getAccessToken(): Promise<string | null>;
  /**
   * The API answered 401 to `rejectedToken`. Synchronous and idempotent: the session ends only
   * when that token is still the current one.
   */
  reportUnauthorized(rejectedToken: string): void;
}

let connected: SessionLink | null = null;

/**
 * Connected outside React, before the first render, so no query can run without it.
 * `null` disconnects (tests, hot reload).
 */
export function connectSession(link: SessionLink | null): void {
  connected = link;
}

export function currentSessionLink(): SessionLink | null {
  return connected;
}
