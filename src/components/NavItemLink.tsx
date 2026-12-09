import { NavLink } from 'react-router';

interface NavItemLinkProps {
  readonly to: string;
  readonly label: string;
}

/**
 * A navigation item of an area's own row, such as «Gestão»'s: its name on top and, under the
 * current one, a 4 px indicator. The router sets `aria-current="page"` on the current item (its
 * path or any path under it); the name turns semibold success green, so the state never rests on
 * colour. The indicator is a border, not a background, so it survives forced colours.
 */
export function NavItemLink({ to, label }: NavItemLinkProps) {
  return (
    <NavLink to={to} className="grid min-h-11 content-start justify-items-center gap-1 rounded-sm">
      {({ isActive }) => (
        <>
          <span
            className={
              isActive ? 'font-semibold text-success-green' : 'text-off-white underline-offset-8 hover:underline'
            }
          >
            {label}
          </span>
          {isActive && <span aria-hidden="true" className="w-full rounded-full border-b-4 border-success-green" />}
        </>
      )}
    </NavLink>
  );
}
