import type { ReactNode } from 'react';
import { NavLink } from 'react-router';

import { MenuIcon, type MenuIconName } from './MenuIcon';

/** Every item of the side menu: a 44 px tall row, its 44 px icon box first. */
const itemBase = 'flex min-h-11 w-full items-center gap-2.5 rounded-[1.375rem] text-left font-medium';

/** A link or a button of the side menu, at rest. */
export const menuActionClasses = `${itemBase} cursor-pointer text-off-white hover:bg-off-white/10`;

/**
 * The current page: gold text on an opaque gold tint, inside a gold inset ring. Forced colours drop the
 * ring and the tint, so an outline stands in for them there; the semibold name and
 * `aria-current` never rest on colour.
 */
const currentClasses = `${itemBase} font-semibold text-og-gold menu-current-fill inset-ring inset-ring-og-gold/45 forced-colors:outline-2 forced-colors:outline-solid forced-colors:-outline-offset-2`;

interface MenuItemLabelProps {
  readonly name: string;
  /** The second line: «Em breve» under an unbuilt area, the e-mail under «Sair». */
  readonly note?: ReactNode;
  /** Id of the note, when it describes its item instead of naming it. */
  readonly noteId?: string;
  /** Id of the name, when it alone names its item. */
  readonly nameId?: string;
}

/**
 * The item's name and its note. While the menu is collapsed they are hidden visually but kept
 * for screen readers (`sr-only`), so every item is named in both states; the expanded menu
 * (`data-expanded` on the menu, the `group`) shows them beside the icon. The column has a fixed
 * width, so the text never reflows while the menu's width animates.
 */
export function MenuItemLabel({ name, note, noteId, nameId }: MenuItemLabelProps) {
  return (
    <span className="sr-only group-data-expanded:not-sr-only">
      <span className="flex w-40 flex-col gap-0.5 py-1">
        <span id={nameId}>{name}</span>
        {note !== undefined && (
          <span id={noteId} className="text-xs font-normal wrap-anywhere text-green-gray">
            {note}
          </span>
        )}
      </span>
    </span>
  );
}

interface MenuLinkProps {
  readonly to: string;
  readonly label: string;
  readonly icon: MenuIconName;
}

/** A built area: the router sets `aria-current="page"` for its path or any path under it. */
export function MenuLink({ to, label, icon }: MenuLinkProps) {
  return (
    <NavLink to={to} className={({ isActive }) => (isActive ? currentClasses : menuActionClasses)}>
      <MenuIcon name={icon} />
      <MenuItemLabel name={label} />
    </NavLink>
  );
}

interface MenuUnavailableProps {
  readonly label: string;
  readonly icon: MenuIconName;
}

/**
 * An area not built yet (NAV-02): plain text in green gray with «Em breve» under its name, so the
 * state never rests on colour (EXP-03). Never a link, a button or a focus stop, with no pointer
 * or hover cue.
 */
export function MenuUnavailable({ label, icon }: MenuUnavailableProps) {
  return (
    <span className={`${itemBase} text-green-gray`}>
      <MenuIcon name={icon} />
      <MenuItemLabel name={label} note="Em breve" />
    </span>
  );
}
