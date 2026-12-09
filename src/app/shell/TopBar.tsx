import type { ReactNode } from 'react';

import { BrandMark } from '../../components/BrandMark';
import type { NavigationArea } from './navigation';
import { ShellContainer } from './ShellContainer';
import { SideMenu } from './SideMenu';

interface TopBarProps {
  readonly areas: readonly NavigationArea[];
  /** The side menu's last group; the full app puts `SessionUser` here. */
  readonly sessionSlot?: ReactNode;
}

/**
 * The page's banner: the OG LAB logo, aligned with the content, and the floating side menu,
 * which holds the areas, «Gestão» and «Sair» (decisions, 2026-12-09). The menu is fixed to the
 * viewport, so its place in the banner only sets its Tab order: after the skip link, before the
 * content.
 */
export function TopBar({ areas, sessionSlot }: TopBarProps) {
  return (
    <header className="pt-4 sm:pt-6">
      <ShellContainer>
        <div className="shell-inset flex">
          <BrandMark />
        </div>
      </ShellContainer>
      <SideMenu areas={areas} sessionSlot={sessionSlot} />
    </header>
  );
}
