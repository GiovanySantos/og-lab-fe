import { Outlet } from 'react-router';

import { ShellContainer } from './ShellContainer';
import { TopBar } from './TopBar';

export function AppShell() {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-10 focus:rounded-lg focus:bg-off-white focus:px-4 focus:py-2 focus:font-semibold focus:text-plant-black"
      >
        Pular para o conteúdo
      </a>
      <TopBar />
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
