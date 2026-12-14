import { NavLink } from 'react-router';

import { segmentClasses, segmentedClasses } from '../../components/segmentedClasses';
import { dadosPaths } from './dadosPaths';

const tabs = [
  { to: dadosPaths.health, label: 'Saúde' },
  { to: dadosPaths.insights, label: 'Insights' },
] as const;

/**
 * «Saúde» and «Insights», each a page of its own: links, so the tab lives in the address, in a
 * segmented pill. The current one is a lighter fill with `aria-current="page"`, never a
 * coloured border (design-system.md, «Mosaic»).
 */
export function DadosTabs() {
  return (
    <nav aria-label="Dados" className="flex-none">
      <ul className={segmentedClasses}>
        {tabs.map(({ to, label }) => (
          <li key={to}>
            <NavLink
              to={to}
              className={({ isActive }) => `px-4 ${segmentClasses(isActive)}`}
            >
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
