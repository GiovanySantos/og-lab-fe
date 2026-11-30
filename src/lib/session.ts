/** The HTTP layer's only view of the session; `lib` never imports a feature. */
export interface SessionLink {
  /**
   * Current access token, refreshed on demand once it is inside its refresh margin. Null
   * without a session. Throws `NetworkError` when the token has really expired and a refresh
   * cannot happen now. Callers bound it with their own timeout.
   */
  getAccessToken(): Promise<string | null>;
  /**
   * The API answered 401 to `rejectedToken`. Synchronous and idempotent: only a 401 for the
   * current token acts, by running one refresh.
   */
  reportUnauthorized(rejectedToken: string): void;
  /**
   * The API answered 403 `password-change-required`: the account must set its own password
   * before any other request, so the guard sends the person to `/trocar-senha`.
   */
  reportPasswordChangeRequired(): void;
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
