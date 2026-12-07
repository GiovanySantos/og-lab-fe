import type { ReactNode } from 'react';

import { BrandMark } from '../../components/BrandMark';
import { MainNavigation } from './MainNavigation';
import type { NavigationArea } from './navigation';
import { ShellContainer } from './ShellContainer';

interface TopBarProps {
  readonly areas: readonly NavigationArea[];
  /** Right slot of the bar, after the navigation; the full app puts `SessionUser` here. */
  readonly sessionSlot?: ReactNode;
}

export function TopBar({ areas, sessionSlot }: TopBarProps) {
  return (
    <header className="pt-4 sm:pt-6">
      <ShellContainer>
        <div className="shell-inset flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-xl bg-oglab-green py-3">
          <BrandMark />
          <div className="order-last w-full xl:order-none xl:w-auto">
            <MainNavigation areas={areas} />
          </div>
          {sessionSlot}
        </div>
      </ShellContainer>
    </header>
  );
}
