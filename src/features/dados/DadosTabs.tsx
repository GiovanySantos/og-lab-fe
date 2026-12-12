import { NavLink } from 'react-router';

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
      <ul className="inline-flex gap-0.5 rounded-[1.375rem] bg-plant-black/35 p-0.75">
        {tabs.map(({ to, label }) => (
          <li key={to}>
            <NavLink
              to={to}
              className={({ isActive }) =>
                `grid h-9.5 items-center rounded-[1.1875rem] border border-transparent px-4 font-medium whitespace-nowrap ${isActive ? 'bg-off-white font-semibold text-plant-black forced-colors:border-[Highlight]' : 'hover:bg-off-white/10'}`
              }
            >
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
