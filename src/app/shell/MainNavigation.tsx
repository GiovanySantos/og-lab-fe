import { NavItemLink } from '../../components/NavItemLink';
import type { NavigationArea } from './navigation';
import { UnavailableLabel } from './UnavailableLabel';

interface MainNavigationProps {
  readonly areas: readonly NavigationArea[];
}

export function MainNavigation({ areas }: MainNavigationProps) {
  return (
    <nav aria-label="Principal">
      {/* Every item is a two-row grid with the name on top, so all names share one line. */}
      <ul className="flex flex-wrap items-start justify-center gap-x-5 gap-y-2">
        {areas.map((area) => (
          <li key={area.label} className="text-center">
            {area.to === null ? <UnavailableLabel label={area.label} /> : <NavItemLink to={area.to} label={area.label} />}
          </li>
        ))}
      </ul>
    </nav>
  );
}
