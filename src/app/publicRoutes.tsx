import type { RouteObject } from 'react-router';

import { PublicClosedPage } from '../features/diarios/public/PublicClosedPage';
import { PublicNotFoundPage } from '../features/diarios/public/PublicNotFoundPage';
import { PublicShell } from '../features/diarios/public/PublicShell';
import { LeavePublicPages, PublicRouteError } from './PublicFallbacks';

/**
 * The public pages (docs/specs/diaries.md, «Public diaries»): the public diaries list and each
 * public diary, and the not-found page for any other address under `/public`. The page is its own
 * chunk; no member route, provider or shell is in this table. While public diaries are closed
 * (`open` false, decisions 2026-12-22) the list and every diary show `PublicClosedPage` and load
 * nothing; the pages stay for their return by link only.
 */
export function publicRoutesFor(open: boolean): RouteObject[] {
  return [
    {
      path: 'public',
      element: <PublicShell />,
      errorElement: <PublicRouteError />,
      children: [
        open
          ? {
              path: 'diaries/:id?',
              lazy: async () => ({
                Component: (await import('../features/diarios/public/PublicDiariesPage')).PublicDiariesPage,
              }),
            }
          : { path: 'diaries/:id?', element: <PublicClosedPage /> },
        { path: '*', element: <PublicNotFoundPage /> },
        { index: true, element: <PublicNotFoundPage /> },
      ],
    },
    { path: '*', element: <LeavePublicPages /> },
  ];
}

/** The public pages as the app serves them: closed until the impact assessment is done (LGPD). */
export const publicRoutes: RouteObject[] = publicRoutesFor(false);
