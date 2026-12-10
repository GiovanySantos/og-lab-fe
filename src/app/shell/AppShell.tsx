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
    // The shell keeps the menu off the logo and the content (decisions, 2026-12-09): below `md`,
    // room under the content for the phone's bottom bar (about 96 px, plus the safe area); from
    // `md`, a left padding that puts the content 112 px from the window's edge, past the pill.
    <div className="flex min-h-dvh flex-col pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-0 md:pl-13">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-30 focus:rounded-lg focus:bg-off-white focus:px-4 focus:py-2 focus:font-semibold focus:text-plant-black"
      >
        Pular para o conteúdo
      </a>
      <TopBar areas={areas} sessionSlot={sessionSlot} accountSlot={accountSlot} />
      <main id="conteudo" tabIndex={-1} className="flex-1 pb-16 focus:outline-none">
        <ShellContainer>
          <div className="shell-inset">
            <Outlet />
          </div>
        </ShellContainer>
      </main>
      {overlay}
    </div>
  );
}
