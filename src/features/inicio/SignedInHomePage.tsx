import { useSession } from '../auth/useSession';
import { HomePage } from './HomePage';

/** The signed-in home page; it renders only behind `RequireSession`. */
export function SignedInHomePage() {
  const { state } = useSession();

  return <HomePage isAdmin={state.status === 'signedIn' && state.user.isAdmin} />;
}
