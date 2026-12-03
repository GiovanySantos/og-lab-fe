import type { ReactNode } from 'react';

import { useSession } from '../auth/useSession';

interface RequireAdminProps {
  /** What anyone else sees: the app's not-found page, so the area's existence shows nowhere. */
  readonly fallback: ReactNode;
  readonly children: ReactNode;
}

/**
 * The staff area exists on screen only for an admin; anyone else gets `fallback` and sends no
 * `/admin` request. It only serves the UI: `/admin` checks the token, an active account and the
 * admin role on every request (decision log, 2026-11-28, «the API enforces access»).
 */
export function RequireAdmin({ fallback, children }: RequireAdminProps) {
  const { state } = useSession();

  return state.status === 'signedIn' && state.user.isAdmin ? children : fallback;
}
