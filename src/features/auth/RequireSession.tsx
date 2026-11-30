import type { ReactNode } from 'react';
import { type Location, Navigate, useLocation } from 'react-router';

import { AuthLayout, RestoreFailedPanel, RestoringStatus } from './AuthLayout';
import { changePasswordPath, loginPath } from './authPaths';
import type { SignedOutReason } from './sessionState';
import { useSession } from './useSession';

interface RequireSessionProps {
  /** `/trocar-senha` itself: the one private page a pending password change may open. */
  readonly allowPendingPasswordChange?: boolean;
  readonly children: ReactNode;
}

/**
 * Keeps private screens off the page without a session, and every private page but
 * `/trocar-senha` while the password must change. It only serves the UI: the API enforces
 * access on every request, and the bundle holds no private data.
 */
export function RequireSession({ allowPendingPasswordChange = false, children }: RequireSessionProps) {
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
  if (state.status === 'restoreFailed') {
    return (
      <AuthLayout>
        <RestoreFailedPanel />
      </AuthLayout>
    );
  }
  if (state.status === 'signedOut') {
    return <Navigate to={loginTarget(state.reason, location)} replace />;
  }
  if (state.user.mustChangePassword && !allowPendingPasswordChange) {
    return <Navigate to={withVoltar(changePasswordPath, location)} replace />;
  }
  return children;
}

/** `/entrar`, keeping the current page in `voltar` unless the person chose to leave. */
function loginTarget(reason: SignedOutReason, location: Location): string {
  return reason === 'loggedOut' ? loginPath : withVoltar(loginPath, location);
}

/** `target`, with the current page in `voltar` unless it is the root. */
function withVoltar(target: string, location: Location): string {
  const path = location.pathname + location.search + location.hash;

  return path === '/' ? target : `${target}?voltar=${encodeURIComponent(path)}`;
}
