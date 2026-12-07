import type { RouteObject } from 'react-router';

import { HomePage } from '../../features/inicio/HomePage';
import { v0HomeLink } from '../homeLink';
import { NotFoundPage } from '../NotFoundPage';
import { RouteErrorPage } from '../RouteErrorPage';
import { AppShell } from '../shell/AppShell';
import { v0NavigationAreas } from '../shell/navigation';

/**
 * The published v0 (decisions, 2026-12-07): the shell with every area "Em breve", no session
 * slot, and a home page that greets. No sign-in, no request to og-lab-be and no live class; the
 * full app's routes (`../routes.tsx`) stay in the repository, unrouted, until the first area
 * ships. No path starts with `/session`, `/admin` or `/academy` (`v0Routes.test.tsx`).
 */
export const v0Routes: RouteObject[] = [
  {
    element: <AppShell areas={v0NavigationAreas} />,
    errorElement: <RouteErrorPage home={v0HomeLink} />,
    children: [
      { index: true, element: <HomePage /> },
      { path: '*', element: <NotFoundPage home={v0HomeLink} /> },
    ],
  },
];
