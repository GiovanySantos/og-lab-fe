import { Navigate, type RouteObject } from 'react-router';

import { AcademiaPage } from '../features/academia/AcademiaPage';
import { NotFoundPage } from './NotFoundPage';
import { AppShell } from './shell/AppShell';

export const routes: RouteObject[] = [
  {
    element: <AppShell />,
    children: [
      { index: true, element: <Navigate to="/academia" replace /> },
      { path: 'academia', element: <AcademiaPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
