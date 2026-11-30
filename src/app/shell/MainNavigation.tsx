import { NavItemLink } from '../../components/NavItemLink';
import { navigationAreas } from './navigation';
import { UnavailableLabel } from './UnavailableLabel';

export function MainNavigation() {
  return (
    <nav aria-label="Principal">
      {/* Every item is a two-row grid with the name on top, so all names share one line. */}
      <ul className="flex flex-wrap items-start justify-center gap-x-8 gap-y-2">
        {navigationAreas.map((area) => (
          <li key={area.label} className="text-center">
            {area.to === null ? <UnavailableLabel label={area.label} /> : <NavItemLink to={area.to} label={area.label} />}
          </li>
        ))}
      </ul>
    </nav>
  );
}
