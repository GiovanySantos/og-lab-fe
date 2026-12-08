import { isRecord } from '../../lib/json';
import type { SignedInUser } from './authContract';
import { isPublicAuthPath } from './safeRedirect';

export type SignedOutReason = 'initial' | 'expired' | 'loggedOut';

/**
 * `restoreFailed`: the refresh at boot got no answer it could trust (403, 429, 5xx, a timeout,
 * offline), so the app cannot tell whether a session exists; the person retries or signs in.
 */
export type SessionState =
  | { readonly status: 'restoring' }
  | { readonly status: 'restoreFailed' }
  | { readonly status: 'signedOut'; readonly reason: SignedOutReason }
  | { readonly status: 'signedIn'; readonly user: SignedInUser };

/** The part of the Performance API that tells a reload from a plain navigation. */
export interface NavigationTimingSource {
  readonly getEntriesByType?: (type: string) => readonly unknown[];
}

/**
 * Why there is no session when `restore()` finds none. A reload of a private page that finds
 * no live cookie has lost its session: that reads as an expired session (owner, 2026-11-28).
 * Anything else, a reload of a public page (the sign-in, «Esqueci minha senha», «Definir
 * senha») included, is a first visit.
 */
export function initialSignedOutReason(
  pathname: string = window.location.pathname,
  timing: NavigationTimingSource | undefined = readPerformance(),
): SignedOutReason {
  if (isPublicAuthPath(pathname)) {
    return 'initial';
  }
  try {
    const [entry] = timing?.getEntriesByType?.('navigation') ?? [];
    return isRecord(entry) && entry['type'] === 'reload' ? 'expired' : 'initial';
  } catch {
    return 'initial';
  }
}

function readPerformance(): NavigationTimingSource | undefined {
  return typeof performance === 'undefined' ? undefined : performance;
}
