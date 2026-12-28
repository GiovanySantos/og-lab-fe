import { useContext, useId } from 'react';
import { createPortal } from 'react-dom';

import { useSession } from '../../features/auth/useSession';
import { signOutFailureMessage, useSignOut } from '../../features/auth/useSignOut';
import { dadosPaths } from '../../features/dados/dadosPaths';
import { untriagedLabel } from '../../features/gestao/bugs/bugFormat';
import { useUntriagedBugCount } from '../../features/gestao/bugs/bugsApi';
import { gestaoPath } from '../../features/gestao/gestaoPaths';
import { MenuAlertSlotContext } from './menuAlertSlot';
import { MenuIcon } from './MenuIcon';
import { MenuItemLabel, MenuLink, menuActionClasses } from './SideMenuItem';

/**
 * The side menu's last group, after a rule: «Gestão» and «Dados» for an admin, then «Sair», whose note is
 * the signed-in e-mail, read as the button's description («Conectado como …»), so its name stays
 * «Sair». A long e-mail wraps, never truncates. The link only serves the UI: `/admin` decides on
 * every request. «Gestão» carries how many beta reports wait for triage (`useUntriagedBugCount`).
 */
export function SessionUser() {
  const { state } = useSession();
  const { pending, failures, signOut } = useSignOut();
  const nameId = useId();
  const emailId = useId();
  const alertSlot = useContext(MenuAlertSlotContext);
  const untriaged = useUntriagedBugCount();

  if (state.status !== 'signedIn') {
    return null;
  }

  return (
    <>
      <div
        aria-hidden="true"
        className="mx-1 h-8 w-px flex-none bg-off-white/18 forced-colors:bg-[CanvasText] md:mx-2 md:my-1 md:h-px md:w-auto"
      />
      <ul className="flex flex-none gap-0.5 md:flex-col md:gap-1.5">
        {state.user.isAdmin && (
          <>
            <li>
              <MenuLink
                to={gestaoPath}
                label="Gestão"
                icon="settings"
                badge={untriaged === null ? undefined : { count: untriaged, note: untriagedLabel(untriaged) }}
              />
            </li>
            <li>
              <MenuLink to={dadosPaths.health} label="Dados" icon="dice" />
            </li>
          </>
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
        </li>
      </ul>
      {/* An alert inserted with its text is announced; a new key inserts it anew on each failure.
          It lives outside the menu's scroll (the slot), above the phone's bar or under the
          expanded pill's items, drawn only while expanded there. */}
      {failures > 0 &&
        !pending &&
        alertSlot !== null &&
        createPortal(
          <p
            key={failures}
            role="alert"
            className="rounded-2xl border border-off-white/18 bg-oglab-green px-4 py-2 text-sm md:sr-only md:rounded-none md:border-0 md:bg-transparent md:group-data-expanded:not-sr-only md:group-data-expanded:mt-1 md:group-data-expanded:px-2"
          >
            {signOutFailureMessage}
          </p>,
          alertSlot,
        )}
    </>
  );
}
