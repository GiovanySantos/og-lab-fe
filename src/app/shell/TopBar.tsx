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
 * The page's banner: the OG LAB logo, aligned with the content, and the floating side menu,
 * which holds the areas, «Gestão» and «Sair» (decisions, 2026-12-09). The menu is fixed to the
 * viewport, so its place in the banner only sets its Tab order: after the skip link, before the
 * content.
 */
export function TopBar({ areas, sessionSlot, accountSlot }: TopBarProps) {
  return (
    <header className="relative pt-4 sm:pt-6">
      <ShellContainer>
        <div className="shell-inset flex">
          <BrandMark />
        </div>
      </ShellContainer>
      <SideMenu areas={areas} sessionSlot={sessionSlot} />
      {/* After the menu in the DOM, so Tab keeps the menu first; drawn level with the logo. */}
      {accountSlot !== undefined && (
        <div className="pointer-events-none absolute inset-x-0 top-[1.375rem] sm:top-[1.875rem]">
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
