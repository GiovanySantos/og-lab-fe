import type { ReactNode } from 'react';
import { type Location, Navigate, useLocation } from 'react-router';

import { AuthLayout, RestoringStatus } from './AuthLayout';
import type { SignedOutReason } from './sessionState';
import { useSession } from './useSession';

interface RequireSessionProps {
  readonly children: ReactNode;
}

/**
 * Keeps private screens off the page without a session. It only serves the UI: the API
 * enforces access on every request, and the bundle holds no private data.
 */
export function RequireSession({ children }: RequireSessionProps) {
  const { state } = useSession();
  const location = useLocation();

  if (state.status === 'restoring') {
    // The login page's layout and status block, so the two never look like different screens.
    return (
      <AuthLayout>
        <RestoringStatus />
      </AuthLayout>
    );
  }
  if (state.status === 'signedOut') {
    return <Navigate to={loginTarget(state.reason, location)} replace />;
  }
  return children;
}

/** `/entrar`, keeping the current page in `voltar` unless the person chose to leave. */
function loginTarget(reason: SignedOutReason, location: Location): string {
  const path = location.pathname + location.search + location.hash;

  if (reason === 'loggedOut' || path === '/') {
    return '/entrar';
  }
  return `/entrar?voltar=${encodeURIComponent(path)}`;
}
