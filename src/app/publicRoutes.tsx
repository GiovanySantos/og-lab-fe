import type { RouteObject } from 'react-router';

import { PublicNotFoundPage } from '../features/diarios/public/PublicNotFoundPage';
import { PublicShell } from '../features/diarios/public/PublicShell';
import { LeavePublicPages, PublicRouteError } from './PublicFallbacks';

/**
 * The public pages (docs/specs/diaries.md, «Public diaries»): the public diaries list and each
 * public diary, and the not-found page for any other address under `/public`. The page is its own
 * chunk; no member route, provider or shell is in this table.
 */
export const publicRoutes: RouteObject[] = [
  {
    path: 'public',
    element: <PublicShell />,
    errorElement: <PublicRouteError />,
    children: [
      {
        path: 'diaries/:id?',
        lazy: async () => ({
          Component: (await import('../features/diarios/public/PublicDiariesPage')).PublicDiariesPage,
        }),
      },
      { path: '*', element: <PublicNotFoundPage /> },
      { index: true, element: <PublicNotFoundPage /> },
    ],
  },
  { path: '*', element: <LeavePublicPages /> },
];
