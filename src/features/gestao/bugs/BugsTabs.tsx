import { Link, useLocation } from 'react-router';

import { gestaoPaths } from '../gestaoPaths';

/**
 * «Relatos» and «Problemas», each a page of its own, in the segmented pill of «Dados»' tabs: the
 * current one a lighter fill with `aria-current="page"`. An opened report keeps «Relatos» current.
 */
export function BugsTabs() {
  const { pathname } = useLocation();
  const problems = pathname.startsWith(gestaoPaths.problems);
  const tabs = [
    { to: gestaoPaths.bugs, label: 'Relatos', current: !problems },
    { to: gestaoPaths.problems, label: 'Problemas', current: problems },
  ];

  return (
    <nav aria-label="Bugs" className="mt-4 flex-none short:mt-2">
      <ul className="inline-flex gap-0.5 rounded-[1.375rem] bg-plant-black/35 p-0.75">
        {tabs.map(({ to, label, current }) => (
          <li key={to}>
            <Link
              to={to}
              aria-current={current ? 'page' : undefined}
              className={`grid h-9.5 items-center rounded-[1.1875rem] border border-transparent px-4 font-medium whitespace-nowrap ${current ? 'bg-off-white font-semibold text-plant-black forced-colors:border-[Highlight]' : 'hover:bg-off-white/10'}`}
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
