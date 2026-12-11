import { Outlet } from 'react-router';

import { BrandMark } from '../../../components/BrandMark';
import { ShellContainer } from '../../../app/shell/ShellContainer';

/**
 * The frame of the public pages (owner, 2026-12-11): «OG LAB» as plain text in the banner and
 * nothing else, no side menu, no menu bar, no avatar, no «Entrar», no link out. From `md` it is
 * exactly the window's height, as the members' shell, so the page never scrolls and each tile
 * scrolls inside; below `md` the page scrolls.
 */
export function PublicShell() {
  return (
    <div className="flex min-h-dvh flex-col pb-4 md:grid md:h-dvh md:min-h-0 md:grid-rows-[auto_minmax(0,1fr)] md:gap-y-6 md:pb-6 short:gap-y-3 short:pb-3">
      <header className="pt-4 sm:pt-6 short:pt-3">
        <ShellContainer>
          <div className="shell-inset flex">
            <BrandMark />
          </div>
        </ShellContainer>
      </header>
      <main id="conteudo" tabIndex={-1} className="flex-1 focus:outline-none md:min-h-0 md:overflow-y-auto">
        <ShellContainer fill>
          <div className="shell-inset md:flex md:min-h-0 md:flex-1 md:flex-col">
            <Outlet />
          </div>
        </ShellContainer>
      </main>
    </div>
  );
}
