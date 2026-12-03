import { NavItemLink } from '../../components/NavItemLink';
import { SignOutButton } from '../../features/auth/SignOutButton';
import { useSession } from '../../features/auth/useSession';
import { gestaoPath } from '../../features/gestao/gestaoPaths';

/**
 * Right slot of the top bar: who is signed in, «Gestão» for an admin, and «Sair». A long
 * e-mail wraps, never truncates. The link only serves the UI: `/admin` decides on every request.
 */
export function SessionUser() {
  const { state } = useSession();

  if (state.status !== 'signedIn') {
    return null;
  }

  return (
    <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-x-4 gap-y-2">
      <p className="min-w-0 wrap-anywhere">
        <span className="sr-only">Conectado como </span>
        {state.user.email}
      </p>
      {state.user.isAdmin && <NavItemLink to={gestaoPath} label="Gestão" align="center" />}
      <SignOutButton variant="bar" />
    </div>
  );
}
