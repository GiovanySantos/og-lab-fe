import type { ReactNode } from 'react';
import { Outlet } from 'react-router';

import type { NavigationArea } from './navigation';
import { ShellContainer } from './ShellContainer';
import { TopBar } from './TopBar';

interface AppShellProps {
  /** The menu areas, in order: the full app's map, or the v0's with every area "Em breve". */
  readonly areas: readonly NavigationArea[];
  /** The right slot of the top bar, such as who is signed in; nothing when omitted (the v0). */
  readonly sessionSlot?: ReactNode;
}

export function AppShell({ areas, sessionSlot }: AppShellProps) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-10 focus:rounded-lg focus:bg-off-white focus:px-4 focus:py-2 focus:font-semibold focus:text-plant-black"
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
