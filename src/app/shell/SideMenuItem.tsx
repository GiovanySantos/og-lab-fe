import { type ReactNode, useId } from 'react';
import { NavLink } from 'react-router';

import { CountBadge, CountNote } from './CountBadge';
import { MenuIcon, type MenuIconName } from './MenuIcon';

/**
 * Every item of the menu. On phones (below `md`) it is a tab of the bottom bar, at least 62 px
 * wide and 56 px tall, its icon above its short name; from `md` it is a 44 px tall row of the
 * side pill, its 44 px icon box first. The focus ring is drawn inside the item, so the menu's
 * scroll never clips it.
 */
const itemBase =
  'flex min-h-14 min-w-15.5 flex-none flex-col items-center justify-center rounded-[1.25rem] px-1 py-0.5 text-center font-medium focus-visible:-outline-offset-2 md:min-h-11 md:w-full md:min-w-0 md:flex-row md:justify-start md:gap-2.5 md:rounded-[1.375rem] md:p-0 md:text-left';

/** A link or a button of the menu, at rest. */
export const menuActionClasses = `${itemBase} cursor-pointer text-off-white hover:bg-off-white/10`;

/**
 * The current page: gold text on an opaque gold tint, inside a gold inset ring. Forced colours
 * drop the ring and the tint, so an outline stands in for them there; the semibold name and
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
 * The item's name and its note.
 *
 * - Phones: the name is always shown, 11 px, under the icon; the note is kept for screen readers
 *   only (`sr-only`), so «Em breve» stays in the item's accessible name.
 * - From `md`: while the pill is collapsed both are hidden visually but kept for screen readers,
 *   so every item is named in both states; the expanded pill (`data-expanded` on the menu, the
 *   `group`) shows them beside the icon, in a column of fixed width, so the text never reflows
 *   while the pill's width animates, and with tight lines, so name and note (36 px) fit the
 *   44 px row: the rows keep their height, and an item never moves under the pointer that
 *   opened the pill.
 */
export function MenuItemLabel({ name, note, noteId, nameId }: MenuItemLabelProps) {
  return (
    <span className="sr-only max-md:not-sr-only md:group-data-expanded:not-sr-only">
      <span className="flex flex-col items-center md:w-40 md:items-start md:gap-0.5">
        <span id={nameId} className="text-[0.6875rem] leading-[1.1] whitespace-nowrap md:text-base md:leading-[1.2] md:whitespace-normal">
          {name}
        </span>
        {note !== undefined && (
          <span id={noteId} className="sr-only text-xs leading-[1.2] font-normal wrap-anywhere text-green-gray md:not-sr-only">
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
  /** A count on the icon's corner, with what it means; nothing at 0. */
  readonly badge?: { readonly count: number; readonly note: string } | undefined;
}

/**
 * A built area: the router sets `aria-current="page"` for its path or any path under it. The home
 * page's link (`/`) matches its own path only (`end`), or it would be current on every page.
 */
export function MenuLink({ to, label, icon, badge }: MenuLinkProps) {
  const noteId = useId();
  const counted = badge !== undefined && badge.count > 0;

  return (
    <>
      <NavLink
        to={to}
        end={to === '/'}
        aria-describedby={counted ? noteId : undefined}
        className={({ isActive }) => (isActive ? currentClasses : menuActionClasses)}
      >
        {counted ? (
          <span className="relative flex flex-none">
            <MenuIcon name={icon} />
            <CountBadge count={badge.count} />
          </span>
        ) : (
          <MenuIcon name={icon} />
        )}
        <MenuItemLabel name={label} />
      </NavLink>
      {counted && <CountNote id={noteId}>{badge.note}</CountNote>}
    </>
  );
}

interface MenuUnavailableProps {
  readonly label: string;
  readonly icon: MenuIconName;
}

/**
 * An area not built yet (NAV-02): plain text in green gray with «Em breve» after its name, so the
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
