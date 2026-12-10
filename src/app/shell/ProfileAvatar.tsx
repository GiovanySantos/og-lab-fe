import { NavLink } from 'react-router';

import { useSession } from '../../features/auth/useSession';
import { initialsOf, useProfile } from '../../features/perfil/api/profileApi';
import { profilePath } from '../../features/perfil/profilePath';

/**
 * The round avatar at the top right of every signed-in page (docs/specs/profile.md): the
 * member's initials, 44 px, named «Perfil», opening `/perfil`, where it is marked current. The
 * profile's name wins over the session's, so a name saved in the profile shows at once.
 */
export function ProfileAvatar() {
  const { state } = useSession();
  const profile = useProfile();

  if (state.status !== 'signedIn') {
    return null;
  }

  const initials = initialsOf(profile.data?.displayName ?? state.user.displayName, state.user.email);

  return (
    <NavLink
      to={profilePath}
      aria-label="Perfil"
      title="Perfil"
      className="flex size-11 flex-none items-center justify-center rounded-full border border-transparent bg-tile-green text-[0.9375rem] font-bold text-off-white hover:bg-tile-deep-green aria-[current=page]:border-og-gold aria-[current=page]:ring-2 aria-[current=page]:ring-og-gold/45"
    >
      <span aria-hidden="true">{initials}</span>
    </NavLink>
  );
}
