import { useSession } from '../auth/useSession';
import { HomePage } from './HomePage';

/**
 * The signed-in home page: greets by the person's display name, or by their e-mail when they
 * have none (decisions, 2026-12-08). It renders only behind `RequireSession`.
 */
export function SignedInHomePage() {
  const { state } = useSession();
  const user = state.status === 'signedIn' ? state.user : null;

  return <HomePage name={user === null ? undefined : (user.displayName ?? user.email)} />;
}
