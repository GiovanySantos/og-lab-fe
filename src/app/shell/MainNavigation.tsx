import { NavLink } from 'react-router';

import { navigationAreas } from './navigation';
import { UnavailableLabel } from './UnavailableLabel';

/** Under the current area's name. A border, not a background, so it survives forced colours. */
function CurrentPageIndicator() {
  return <span aria-hidden="true" className="w-full rounded-full border-b-4 border-success-green" />;
}

export function MainNavigation() {
  return (
    <nav aria-label="Principal">
      {/* Every item is a two-row grid with the name on top, so all names share one line. */}
      <ul className="flex flex-wrap items-start justify-center gap-x-8 gap-y-2">
        {navigationAreas.map((area) => (
          <li key={area.label} className="text-center">
            {area.to === null ? (
              <UnavailableLabel label={area.label} />
            ) : (
              <NavLink
                to={area.to}
                className="grid min-h-11 content-start justify-items-center gap-1 rounded-sm"
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={
                        isActive
                          ? 'font-semibold text-success-green'
                          : 'text-off-white underline-offset-8 hover:underline'
                      }
                    >
                      {area.label}
                    </span>
                    {isActive && <CurrentPageIndicator />}
                  </>
                )}
              </NavLink>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}
