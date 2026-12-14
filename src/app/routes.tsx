import { Navigate, Outlet, type RouteObject } from 'react-router';

import { AcademiaPage } from '../features/academia/AcademiaPage';
import { RequireSchedule } from '../features/academia/schedule/RequireSchedule';
import { ChangePasswordPage } from '../features/auth/ChangePasswordPage';
import { ForgotPasswordPage } from '../features/auth/ForgotPasswordPage';
import { LoginPage } from '../features/auth/LoginPage';
import { RequireSession } from '../features/auth/RequireSession';
import { SetPasswordPage } from '../features/auth/SetPasswordPage';
import { dadosPaths } from '../features/dados/dadosPaths';
import { gestaoPaths } from '../features/gestao/gestaoPaths';
import { RequireAdmin } from '../features/gestao/RequireAdmin';
import { SignedInHomePage } from '../features/inicio/SignedInHomePage';
import { NicknameGate } from '../features/perfil/NicknameGate';
import { ProfilePage } from '../features/perfil/ProfilePage';
import { liveClassRoute } from '../features/live/livePaths';
import { NotFoundPage } from './NotFoundPage';
import { ToastProvider } from '../components/Toast';
import { RouteErrorPage } from './RouteErrorPage';
import { AppShell } from './shell/AppShell';
import { AccountMenu } from './shell/AccountMenu';
import { navigationAreas } from './shell/navigation';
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
    {
      index: true,
      lazy: async () => ({ Component: (await import('../features/gestao/GestaoHomePage')).GestaoHomePage }),
    },
    {
      path: 'pessoas',
      lazy: async () => ({ Component: (await import('../features/gestao/people/PeoplePage')).PeoplePage }),
    },
    // «Cargos» and «Acesso às aulas ao vivo» became the panel's dialogs (2026-12-11).
    { path: 'cargos', element: <Navigate to={gestaoPaths.home} replace /> },
    { path: 'aulas-ao-vivo', element: <Navigate to={gestaoPaths.home} replace /> },
    {
      path: 'denuncias/:messageId?',
      lazy: async () => ({ Component: (await import('../features/gestao/reports/ReportsPage')).ReportsPage }),
    },
    {
      path: 'cursos/:courseId?',
      lazy: async () => ({ Component: (await import('../features/gestao/courses/CoursesAdminPage')).CoursesAdminPage }),
    },
    { path: '*', element: <NotFoundPage /> },
  ],
};

/**
 * «Dados», for admins only, like «Gestão»: anyone else gets the not-found page, with no request.
 * `/dados` leads to «Saúde»; each tab is its own chunk.
 */
const dadosRoute: RouteObject = {
  path: 'dados',
  element: (
    <RequireAdmin fallback={<NotFoundPage />}>
      <Outlet />
    </RequireAdmin>
  ),
  children: [
    { index: true, element: <Navigate to={dadosPaths.health} replace /> },
    {
      path: 'saude',
      lazy: async () => ({ Component: (await import('../features/dados/SaudePage')).SaudePage }),
    },
    {
      path: 'insights',
      lazy: async () => ({ Component: (await import('../features/dados/InsightsPage')).InsightsPage }),
    },
    { path: '*', element: <NotFoundPage /> },
  ],
};

/**
 * Discussões (docs/specs/discussions.md): the topics' mosaic, a forum's or a topic's list and a
 * discussion, each its own chunk, against og-lab-be's `/discussions` (plan phase 6,
 * decisions 2026-12-14), with «Discussões» in the menu. One toast area serves the whole area, so a notice survives the way back from a discussion that was
 * deleted or removed.
 */
const discussoesRoute: RouteObject = {
  path: 'discussoes',
  element: (
    <ToastProvider>
      <Outlet />
    </ToastProvider>
  ),
  children: [
    {
      index: true,
      lazy: async () => ({
        Component: (await import('../features/discussoes/DiscussionsHomePage')).DiscussionsHomePage,
      }),
    },
    {
      path: 'd/:id',
      lazy: async () => ({ Component: (await import('../features/discussoes/DiscussionPage')).DiscussionPage }),
    },
    {
      path: ':forum/:topic?',
      lazy: async () => ({
        Component: (await import('../features/discussoes/DiscussionListPage')).DiscussionListPage,
      }),
    },
  ],
};

/** The Academia OG: its first screen and, each its own chunk, a course, a lesson, the agenda and the live class page. */
const academiaRoutes: RouteObject[] = [
  { path: 'academia', element: <AcademiaPage /> },
  {
    path: 'academia/cursos/:courseId',
    lazy: async () => ({ Component: (await import('../features/academia/CourseDetailPage')).CourseDetailPage }),
  },
  {
    path: 'academia/cursos/:courseId/aulas/:lessonId',
    lazy: async () => ({ Component: (await import('../features/academia/LessonPage')).LessonPage }),
  },
  {
    // «Agenda de aulas», only for who may schedule; anyone else gets the not-found page, with no request.
    path: 'academia/agenda',
    element: (
      <RequireSchedule fallback={<NotFoundPage />}>
        <Outlet />
      </RequireSchedule>
    ),
    children: [
      {
        path: ':classId?',
        lazy: async () => ({ Component: (await import('../features/academia/schedule/SchedulePage')).SchedulePage }),
      },
      {
        path: ':classId/sala',
        lazy: async () => ({ Component: (await import('../features/academia/schedule/ClassRoomPage')).ClassRoomPage }),
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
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
 * The app's routes: the sign-in, «Esqueci minha senha», «Definir senha», the forced password change
 * and, behind the session, the shell with the home page, «Perfil», Discussões, Diários, the
 * Academia OG (decisions, 2026-12-12), only where `academia` says it is released, and, for admins,
 * «Gestão» and «Dados». Every path is the app's own: none starts with `/session`, `/admin`,
 * `/academy`, `/profile`, `/home`, `/diaries` or `/discussions`, which the dev proxy and the
 * hosting Worker send to og-lab-be (`apiPathPattern`; `routes.test.tsx` holds it).
 */
export function appRoutes(academia: boolean): RouteObject[] {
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
          <AppShell
            areas={navigationAreas(academia)}
            sessionSlot={<SessionUser />}
            accountSlot={<AccountMenu />}
            overlay={<NicknameGate />}
          />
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
        ...(academia ? academiaRoutes : []),
        discussoesRoute,
        gestaoRoute,
        dadosRoute,
        { path: '*', element: <NotFoundPage /> },
      ],
    },
  ];
}
