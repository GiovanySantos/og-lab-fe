import { NavLink } from 'react-router';

import { navigationAreas } from './navigation';
import { UnavailableLabel } from './UnavailableLabel';

const linkBase = 'relative inline-flex min-h-11 items-center rounded-sm';
const activeLink = `${linkBase} font-semibold text-success-green after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full after:bg-success-green`;
const idleLink = `${linkBase} text-off-white underline-offset-8 hover:underline`;

export function MainNavigation() {
  return (
    <nav aria-label="Principal">
      <ul className="flex flex-wrap items-center justify-center gap-x-8 gap-y-2">
        {navigationAreas.map((area) => (
          <li key={area.label} className="flex min-h-11 items-center text-center">
            {area.to === null ? (
              <UnavailableLabel label={area.label} />
            ) : (
              <NavLink to={area.to} className={({ isActive }) => (isActive ? activeLink : idleLink)}>
                {area.label}
              </NavLink>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}
