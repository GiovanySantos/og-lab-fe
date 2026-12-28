import type { ReactNode } from 'react';
import { Outlet } from 'react-router';

import type { NavigationArea } from './navigation';
import { ShellContainer } from './ShellContainer';
import { TopBar } from './TopBar';

interface AppShellProps {
  /** The menu areas, in order: the published one with every area "Em breve", or the Academia OG's. */
  readonly areas: readonly NavigationArea[];
  /** The side menu's last group, such as «Gestão» and «Sair»; nothing when omitted. */
  readonly sessionSlot?: ReactNode;
  /** The banner's top right corner: the profile avatar; nothing when omitted. */
  readonly accountSlot?: ReactNode;
  /** Above every page: the required nickname dialog; nothing when omitted. */
  readonly overlay?: ReactNode;
}

export function AppShell({ areas, sessionSlot, accountSlot, overlay }: AppShellProps) {
  return (
    // The shell keeps the menu off the logo and the content (decisions, 2026-12-09). Below `md`,
    // a column with room under the content for the phone's tab bar (owner, 2026-12-28: about
    // 64 px, plus the safe area), none while a conversation holds the full screen.
    //
    // From `md` a grid exactly the window's height, so the page never scrolls (decisions,
    // 2026-12-10, «No page scroll»): a 52 px column for the menu and the content's column; a row
    // for the logo and the avatar, then the content's row. The banner is a subgrid over both
    // rows, which puts the menu in the content's row: its top is the top of the first cards and
    // its bottom the bottom of the last, at any window height (decisions, 2026-12-11). Each page
    // shares the row's height between its parts, and what grows scrolls inside its own card.
    // `main` scrolls only as a last resort, so a page not yet built for this is never cut off;
    // `npm run test:layout` fails any page that needs it.
    <div className="flex min-h-[calc(100dvh-var(--beta-h,0px))] flex-col pb-[calc(4.25rem+env(safe-area-inset-bottom))] max-md:phone-full:pb-0 md:grid md:h-[calc(100dvh-var(--beta-h,0px))] md:min-h-0 md:grid-cols-[3.25rem_minmax(0,1fr)] md:grid-rows-[auto_minmax(0,1fr)] md:gap-y-6 md:pb-6 short:gap-y-3 short:pb-3">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-30 focus:rounded-lg focus:bg-off-white focus:px-4 focus:py-2 focus:font-semibold focus:text-plant-black"
      >
        Pular para o conteúdo
      </a>
      <TopBar areas={areas} sessionSlot={sessionSlot} accountSlot={accountSlot} />
      <main
        id="conteudo"
        tabIndex={-1}
        className="flex-1 pb-4 focus:outline-none max-md:phone-full:pb-0 md:col-start-2 md:row-start-2 md:min-h-0 md:overflow-y-auto md:pb-0"
      >
        <ShellContainer fill>
          <div className="shell-inset md:flex md:min-h-0 md:flex-1 md:flex-col">
            <Outlet />
          </div>
        </ShellContainer>
      </main>
      {overlay}
    </div>
  );
}
