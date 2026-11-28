import { isRecord } from '../../lib/json';
import type { SignedInUser } from './authClient';
import { isLoginPath } from './safeRedirect';

export type SignedOutReason = 'initial' | 'expired' | 'loggedOut';

export type SessionState =
  | { readonly status: 'restoring' }
  | { readonly status: 'signedOut'; readonly reason: SignedOutReason }
  | { readonly status: 'signedIn'; readonly user: SignedInUser };

/** The part of the Performance API that tells a reload from a plain navigation. */
export interface NavigationTimingSource {
  readonly getEntriesByType?: (type: string) => readonly unknown[];
}

/**
 * Why there is no session at boot. The session lives in memory only, so a reload of a
 * private page has just lost it: that reads as an expired session (owner, 2026-11-28).
 * Anything else, a reload of the login page included, is a first visit.
 */
export function initialSignedOutReason(
  pathname: string = window.location.pathname,
  timing: NavigationTimingSource | undefined = readPerformance(),
): SignedOutReason {
  if (isLoginPath(pathname)) {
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
