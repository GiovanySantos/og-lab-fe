import { Navigate, type RouteObject } from 'react-router';

import { AcademiaPage } from '../features/academia/AcademiaPage';
import { ChangePasswordPage } from '../features/auth/ChangePasswordPage';
import { LoginPage } from '../features/auth/LoginPage';
import { RequireSession } from '../features/auth/RequireSession';
import { liveClassRoute } from '../features/live/livePaths';
import { NotFoundPage } from './NotFoundPage';
import { RouteErrorPage } from './RouteErrorPage';
import { AppShell } from './shell/AppShell';

/**
 * Every path is the app's own. None starts with `/session`, `/admin` or `/academy`: the dev
 * proxy and hosting send those to og-lab-be.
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
        <AppShell />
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
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
