import { Button } from '../../components/Button';
import { useSession } from '../../features/auth/useSession';

/** Right slot of the top bar: who is signed in, and «Sair». A long e-mail wraps, never truncates. */
export function SessionUser() {
  const { state, signOut } = useSession();

  if (state.status !== 'signedIn') {
    return null;
  }

  return (
    <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-x-4 gap-y-2">
      <p className="min-w-0 wrap-anywhere">
        <span className="sr-only">Conectado como </span>
        {state.user.email}
      </p>
      <Button variant="bar" onClick={signOut}>
        Sair
      </Button>
    </div>
  );
}
