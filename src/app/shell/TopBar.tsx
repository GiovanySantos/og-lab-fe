import type { ReactNode } from 'react';
import { useLocation } from 'react-router';

import { BrandMark } from '../../components/BrandMark';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { type NavigationArea, phoneTitleFor } from './navigation';
import { PhoneTabBar } from './PhoneTabBar';
import { ShellContainer } from './ShellContainer';
import { SideMenu, pillLayoutQuery } from './SideMenu';

interface TopBarProps {
  readonly areas: readonly NavigationArea[];
  /** The side menu's last group; the full app puts `SessionUser` here. */
  readonly sessionSlot?: ReactNode;
  /** The top right corner, level with the logo: the profile avatar. */
  readonly accountSlot?: ReactNode;
}

/**
 * The page's banner: the OG LAB logo, aligned with the content, and the main navigation, whose
 * place in the banner sets its Tab order: after the skip link, before the content.
 *
 * - From `md` the banner is a subgrid of the shell over its two rows: the logo and the avatar in
 *   the first, the side menu in the content's row, as tall as the cards (decisions, 2026-12-11).
 *   It lets the pointer through to the content it lies over.
 * - Below `md` (owner, 2026-12-28) a 56 px bar stuck to the window's top: the name of the area
 *   (the logo on the home page), the closed beta's «BETA» button and the avatar; the navigation is the tab bar on the bottom edge.
 *   A conversation that holds the full screen hides both (`phone-full`).
 */
export function TopBar({ areas, sessionSlot, accountSlot }: TopBarProps) {
  const wide = useMediaQuery(pillLayoutQuery, true);
  const { pathname } = useLocation();
  const phoneTitle = wide ? null : phoneTitleFor(pathname, areas);

  return (
    <header className="relative max-md:sticky max-md:top-0 max-md:z-20 max-md:bg-plant-black max-md:phone-full:hidden md:pointer-events-none md:col-span-2 md:col-start-1 md:row-span-2 md:row-start-1 md:grid md:grid-cols-subgrid md:grid-rows-subgrid md:pt-6 short:pt-3">
      <div className="md:col-start-2 md:row-start-1">
        <ShellContainer>
          <div className="shell-inset flex items-center gap-2 max-md:pr-16 sm:max-md:pr-22">
            {phoneTitle === null ? (
              <BrandMark />
            ) : (
              // The page's own h1 names it; this repeats the area's name for the eye.
              <p aria-hidden="true" className="min-w-0 truncate text-[1.375rem] leading-14 font-bold">
                {phoneTitle}
              </p>
            )}
            {/* The closed beta's «BETA» button, drawn here by its own root (src/features/beta). */}
            <div data-beta-slot="" className="ml-auto flex md:hidden" />
          </div>
        </ShellContainer>
      </div>
      {wide ? <SideMenu areas={areas} sessionSlot={sessionSlot} /> : <PhoneTabBar areas={areas} />}
      {/* After the menu in the DOM, so Tab keeps the menu first; drawn level with the logo. */}
      {accountSlot !== undefined && (
        <div className="pointer-events-none absolute inset-x-0 top-1.5 md:static md:col-start-2 md:row-start-1 md:self-center">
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
