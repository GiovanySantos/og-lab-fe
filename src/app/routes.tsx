import { Navigate, type RouteObject } from 'react-router';

import { AcademiaPage } from '../features/academia/AcademiaPage';
import { LoginPage } from '../features/auth/LoginPage';
import { RequireSession } from '../features/auth/RequireSession';
import { NotFoundPage } from './NotFoundPage';
import { RouteErrorPage } from './RouteErrorPage';
import { AppShell } from './shell/AppShell';

export const routes: RouteObject[] = [
  // The only public route.
  { path: 'entrar', element: <LoginPage />, errorElement: <RouteErrorPage /> },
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
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
