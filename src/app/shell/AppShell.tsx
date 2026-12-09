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
}

export function AppShell({ areas, sessionSlot }: AppShellProps) {
  return (
    // The left padding keeps the collapsed side menu off the logo and the content: 92 px from the
    // window's edge to the content on phones, 112 px from `sm` (decisions, 2026-12-09).
    <div className="flex min-h-dvh flex-col pl-14 sm:pl-13">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-30 focus:rounded-lg focus:bg-off-white focus:px-4 focus:py-2 focus:font-semibold focus:text-plant-black"
      >
        Pular para o conteúdo
      </a>
      <TopBar areas={areas} sessionSlot={sessionSlot} />
      <main id="conteudo" tabIndex={-1} className="flex-1 pb-16 focus:outline-none">
        <ShellContainer>
          <div className="shell-inset">
            <Outlet />
          </div>
        </ShellContainer>
      </main>
    </div>
  );
}
