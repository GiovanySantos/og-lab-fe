import { Navigate, Outlet, type RouteObject } from 'react-router';

import { AcademiaPage } from '../features/academia/AcademiaPage';
import { ChangePasswordPage } from '../features/auth/ChangePasswordPage';
import { LoginPage } from '../features/auth/LoginPage';
import { RequireSession } from '../features/auth/RequireSession';
import { gestaoPaths } from '../features/gestao/gestaoPaths';
import { RequireAdmin } from '../features/gestao/RequireAdmin';
import { liveClassRoute } from '../features/live/livePaths';
import { NotFoundPage } from './NotFoundPage';
import { RouteErrorPage } from './RouteErrorPage';
import { AppShell } from './shell/AppShell';
import { navigationAreas } from './shell/navigation';
import { SessionUser } from './shell/SessionUser';

/**
 * Every path is the app's own. None starts with `/session`, `/admin` or `/academy`: the dev
 * proxy and hosting send those to og-lab-be (`apiPathPattern`; `routes.test.tsx` holds it).
 */
export const routes: RouteObject[] = [
  // The only public route.
  { path: 'entrar', element: <LoginPage />, errorElement: <RouteErrorPage /> },
  {
    path: 'trocar-senha',
    element: (
      <RequireSession allowPendingPasswordChange>
        <ChangePasswordPage />
      </RequireSession>
    ),
    errorElement: <RouteErrorPage />,
  },
  {
    element: (
      <RequireSession>
        <AppShell areas={navigationAreas} sessionSlot={<SessionUser />} />
      </RequireSession>
    ),
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, element: <Navigate to="/academia" replace /> },
      { path: 'academia', element: <AcademiaPage /> },
      {
        path: liveClassRoute,
        // Its own chunk: only a person who opens a class loads the live page.
        lazy: async () => {
          const { LiveClassPage } = await import('../features/live/LiveClassPage');
          return { Component: LiveClassPage };
        },
      },
      {
        path: 'gestao',
        // The area shows only to an admin; anyone else gets the not-found page, with no request.
        element: (
          <RequireAdmin fallback={<NotFoundPage />}>
            <Outlet />
          </RequireAdmin>
        ),
        children: [
          { index: true, element: <Navigate to={gestaoPaths.people} replace /> },
          {
            path: 'pessoas',
            lazy: async () => ({ Component: (await import('../features/gestao/people/PeoplePage')).PeoplePage }),
          },
          {
            path: 'cargos',
            lazy: async () => ({ Component: (await import('../features/gestao/roles/RolesPage')).RolesPage }),
          },
          {
            path: 'aulas-ao-vivo',
            lazy: async () => ({
              Component: (await import('../features/gestao/liveAccess/LiveAccessPage')).LiveAccessPage,
            }),
          },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
