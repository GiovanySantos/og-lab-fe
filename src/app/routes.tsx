import { Navigate, Outlet, type RouteObject } from 'react-router';

import { AcademiaPage } from '../features/academia/AcademiaPage';
import { ChangePasswordPage } from '../features/auth/ChangePasswordPage';
import { ForgotPasswordPage } from '../features/auth/ForgotPasswordPage';
import { LoginPage } from '../features/auth/LoginPage';
import { RequireSession } from '../features/auth/RequireSession';
import { SetPasswordPage } from '../features/auth/SetPasswordPage';
import { gestaoPaths } from '../features/gestao/gestaoPaths';
import { RequireAdmin } from '../features/gestao/RequireAdmin';
import { SignedInHomePage } from '../features/inicio/SignedInHomePage';
import { NicknameGate } from '../features/perfil/NicknameGate';
import { ProfilePage } from '../features/perfil/ProfilePage';
import { liveClassRoute } from '../features/live/livePaths';
import { NotFoundPage } from './NotFoundPage';
import { RouteErrorPage } from './RouteErrorPage';
import { AppShell } from './shell/AppShell';
import { AccountMenu } from './shell/AccountMenu';
import { type NavigationArea, comingSoonNavigationAreas, navigationAreas } from './shell/navigation';
import { SessionUser } from './shell/SessionUser';

/** «Gestão», for admins only; anyone else gets the not-found page, with no request. */
const gestaoRoute: RouteObject = {
  path: 'gestao',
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
    {
      path: 'denuncias/:messageId?',
      lazy: async () => ({ Component: (await import('../features/gestao/reports/ReportsPage')).ReportsPage }),
    },
    { path: '*', element: <NotFoundPage /> },
  ],
};

/** The Academia OG and its live class page, built but not routed in the app yet. */
const academiaAreaRoutes: RouteObject[] = [
  { path: 'academia', element: <AcademiaPage /> },
  {
    path: liveClassRoute,
    // Its own chunk: only a person who opens a class loads the live page.
    lazy: async () => {
      const { LiveClassPage } = await import('../features/live/LiveClassPage');
      return { Component: LiveClassPage };
    },
  },
];

/**
 * The sign-in, «Esqueci minha senha», «Definir senha», the forced password change and, behind the session, the shell with the home
 * page, «Perfil», the given areas and «Gestão». Every path is the app's own: none starts with `/session`,
 * `/admin`, `/academy`, `/profile`, `/home` or `/diaries`, which the dev proxy and the hosting Worker send to og-lab-be
 * (`apiPathPattern`; `routes.test.tsx` holds it).
 */
function appRoutes(areas: readonly NavigationArea[], areaRoutes: readonly RouteObject[]): RouteObject[] {
  return [
    // The public routes: the sign-in and the two pages of the e-mailed links.
    { path: 'entrar', element: <LoginPage />, errorElement: <RouteErrorPage /> },
    // Case-sensitive: hosting's no-store and the recovery page's own CSP match these exact
    // spellings (config/securityHeaders.ts), so no other case may render either page.
    { path: 'esqueci-senha', caseSensitive: true, element: <ForgotPasswordPage />, errorElement: <RouteErrorPage /> },
    { path: 'definir-senha', caseSensitive: true, element: <SetPasswordPage />, errorElement: <RouteErrorPage /> },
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
          <AppShell areas={areas} sessionSlot={<SessionUser />} accountSlot={<AccountMenu />} overlay={<NicknameGate />} />
        </RequireSession>
      ),
      errorElement: <RouteErrorPage />,
      children: [
        { index: true, element: <SignedInHomePage /> },
        { path: 'perfil', element: <ProfilePage /> },
        {
          path: 'diarios/:id?',
          // Its own chunk: only a member who opens Diários loads it.
          lazy: async () => ({ Component: (await import('../features/diarios/DiariesPage')).DiariesPage }),
        },
        ...areaRoutes,
        gestaoRoute,
        { path: '*', element: <NotFoundPage /> },
      ],
    },
  ];
}

/**
 * The app as published (decisions, 2026-12-08 and 2026-12-10): sign-in, the home page, «Perfil»,
 * Diários, «Gestão» for admins, and in the menu «Início» and «Diários» as links and every other
 * area "Em breve". No
 * Academia OG and no live class route.
 */
export const routes: RouteObject[] = appRoutes(comingSoonNavigationAreas, []);

/**
 * The same app with the Academia OG and the live class routed and in the menu: what the app
 * becomes when that area ships. Only the tests render it, so the area's code stays proven.
 */
export const academiaRoutes: RouteObject[] = appRoutes(navigationAreas, academiaAreaRoutes);
