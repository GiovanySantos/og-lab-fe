import { useId } from 'react';

import { useSession } from '../../features/auth/useSession';
import { signOutFailureMessage, useSignOut } from '../../features/auth/useSignOut';
import { gestaoPath } from '../../features/gestao/gestaoPaths';
import { MenuIcon } from './MenuIcon';
import { MenuItemLabel, MenuLink, menuActionClasses } from './SideMenuItem';

/**
 * The side menu's last group, after a rule: «Gestão» for an admin, then «Sair», whose note is
 * the signed-in e-mail, read as the button's description («Conectado como …»), so its name stays
 * «Sair». A long e-mail wraps, never truncates. The link only serves the UI: `/admin` decides on
 * every request.
 */
export function SessionUser() {
  const { state } = useSession();
  const { pending, failures, signOut } = useSignOut();
  const nameId = useId();
  const emailId = useId();

  if (state.status !== 'signedIn') {
    return null;
  }

  return (
    <>
      <div aria-hidden="true" className="mx-2 my-1 h-px flex-none bg-off-white/18 forced-colors:bg-[CanvasText]" />
      <ul className="flex flex-col gap-1.5">
        {state.user.isAdmin && (
          <li>
            <MenuLink to={gestaoPath} label="Gestão" icon="settings" />
          </li>
        )}
        <li>
          {/* «Sair» waits for the server: «Saindo…» while the request runs (`useSignOut`). */}
          <button
            type="button"
            aria-labelledby={nameId}
            aria-describedby={emailId}
            className={menuActionClasses}
            onClick={signOut}
          >
            <MenuIcon name="signOut" />
            <MenuItemLabel
              name={pending ? 'Saindo…' : 'Sair'}
              nameId={nameId}
              noteId={emailId}
              note={
                <>
                  <span className="sr-only">Conectado como</span> {state.user.email}
                </>
              }
            />
          </button>
          {/* An alert inserted with its text is announced; a new key inserts it anew on each failure. */}
          {failures > 0 && !pending && (
            <p
              key={failures}
              role="alert"
              className="sr-only text-sm group-data-expanded:not-sr-only group-data-expanded:mt-1 group-data-expanded:block group-data-expanded:w-48 group-data-expanded:px-2"
            >
              {signOutFailureMessage}
            </p>
          )}
        </li>
      </ul>
    </>
  );
}
