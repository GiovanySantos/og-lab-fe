import type { ReactNode } from 'react';

import { BrandMark } from '../../components/BrandMark';
import type { NavigationArea } from './navigation';
import { ShellContainer } from './ShellContainer';
import { SideMenu } from './SideMenu';

interface TopBarProps {
  readonly areas: readonly NavigationArea[];
  /** The side menu's last group; the full app puts `SessionUser` here. */
  readonly sessionSlot?: ReactNode;
  /** The top right corner, level with the logo: the profile avatar. */
  readonly accountSlot?: ReactNode;
}

/**
 * The page's banner: the OG LAB logo, aligned with the content, and the side menu, which holds
 * the areas, «Gestão» and «Sair» (decisions, 2026-12-09). Its place in the banner sets the
 * menu's Tab order: after the skip link, before the content. Below `md` the menu is the bar fixed
 * to the window's bottom. From `md` the banner is a subgrid of the shell over its two rows: the
 * logo and the avatar in the first, the menu in the content's row, as tall as the cards
 * (decisions, 2026-12-11). It lets the pointer through to the content it lies over.
 */
export function TopBar({ areas, sessionSlot, accountSlot }: TopBarProps) {
  return (
    <header className="relative pt-4 sm:pt-6 md:pointer-events-none md:col-span-2 md:col-start-1 md:row-span-2 md:row-start-1 md:grid md:grid-cols-subgrid md:grid-rows-subgrid short:pt-3">
      <div className="md:col-start-2 md:row-start-1">
        <ShellContainer>
          <div className="shell-inset flex">
            <BrandMark />
          </div>
        </ShellContainer>
      </div>
      <SideMenu areas={areas} sessionSlot={sessionSlot} />
      {/* After the menu in the DOM, so Tab keeps the menu first; drawn level with the logo. */}
      {accountSlot !== undefined && (
        <div className="pointer-events-none absolute inset-x-0 top-[1.375rem] sm:top-[1.875rem] md:static md:col-start-2 md:row-start-1 md:self-center">
          <ShellContainer>
            <div className="shell-inset flex justify-end">
              <div className="pointer-events-auto">{accountSlot}</div>
            </div>
          </ShellContainer>
        </div>
      )}
    </header>
  );
}
