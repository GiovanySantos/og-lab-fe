import type { ReactNode } from 'react';
import { Navigate, Outlet, type RouteObject } from 'react-router';

import { AcademiaPage } from '../features/academia/AcademiaPage';
import { academiaRoutePatterns } from '../features/academia/academiaPaths';
import { cursosRoute } from '../features/academia/cursos/cursosRoutes';
import { ChangePasswordPage } from '../features/auth/ChangePasswordPage';
import { ForgotPasswordPage } from '../features/auth/ForgotPasswordPage';
import { LoginPage } from '../features/auth/LoginPage';
import { RequireSession } from '../features/auth/RequireSession';
import { SetPasswordPage } from '../features/auth/SetPasswordPage';
import { dadosPaths } from '../features/dados/dadosPaths';
import { gestaoPaths } from '../features/gestao/gestaoPaths';
import { RequireAdmin } from '../features/gestao/RequireAdmin';
import { SignedInHomePage } from '../features/inicio/SignedInHomePage';
import { LegalDocumentPage } from '../features/legal/LegalDocumentPage';
import { SignedInGates } from '../features/legal/LegalGate';
import { ProfilePage } from '../features/perfil/ProfilePage';
import { SecondFactorGate } from '../features/secondFactor/SecondFactorGate';
import { liveClassRoute } from '../features/live/livePaths';
import { LiveReminderNotice } from '../features/academia/aoVivo/LiveReminderNotice';
import { liveRoomRoute } from '../features/academia/aoVivo/liveRoomRoute';
import { NotFoundPage } from './NotFoundPage';
import { ToastProvider } from '../components/Toast';
import { RouteErrorPage } from './RouteErrorPage';
import { type AvatarPhoto, AvatarPhotoContext } from '../features/diarios/avatarPhoto';
import { MemberAvatarPhoto } from '../features/perfil/MemberAvatarPhoto';
import { AppShell } from './shell/AppShell';
import { AccountMenu } from './shell/AccountMenu';
import { type NavigationArea, comingSoonNavigationAreas, navigationAreas } from './shell/navigation';
import { SessionUser } from './shell/SessionUser';
import { bibliotecaPaths } from '../features/biblioteca/bibliotecaPaths';

/** Inside the signed-in shell, each person's round avatar draws their photo (profile v1, reading 15). */
const memberAvatarPhoto: AvatarPhoto = (avatar) => <MemberAvatarPhoto {...avatar} />;

const bugReportsPage = async () => ({ Component: (await import('../features/gestao/bugs/BugReportsPage')).BugReportsPage });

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
      // The second factor's gate (second factor v1): «Denúncias», under the moderators' own
      // permission, works at either level, so it stays outside.
      element: (
        <SecondFactorGate area="Gestão">
          <Outlet />
        </SecondFactorGate>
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
        {
          // «Bugs» (2026-12-28): the reports at `bugs` and `bugs/relatos/:reportId`, the problems below.
          path: 'bugs',
          children: [
            {
              path: 'problemas/:problemId?',
              lazy: async () => ({ Component: (await import('../features/gestao/bugs/ProblemsPage')).ProblemsPage }),
            },
            { index: true, lazy: bugReportsPage },
            { path: 'relatos/:reportId', lazy: bugReportsPage },
          ],
        },
      ],
    },
    // «Cargos» and «Acesso às aulas ao vivo» became the panel's dialogs (2026-12-11).
    { path: 'cargos', element: <Navigate to={gestaoPaths.home} replace /> },
    { path: 'aulas-ao-vivo', element: <Navigate to={gestaoPaths.home} replace /> },
    {
      path: 'denuncias/:messageId?',
      lazy: async () => ({ Component: (await import('../features/gestao/reports/ReportsPage')).ReportsPage }),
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
      <SecondFactorGate area="Dados">
        <Outlet />
      </SecondFactorGate>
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

/**
 * Parceiros (docs/specs/partners.md): the members' screens (the entrance, a section's list or the
 * search, the coupons and a partner's page), the owner's «Meu espaço» and «Criar meu espaço», and
 * the moderation's queue and detail, each its own chunk, against og-lab-be's `/partners`
 * (decisions, 2026-12-18), with «Parceiros» in the menu. The router ranks a static segment above
 * `:id`, so `meu-espaco/:id`, `novo-espaco` and `moderacao` never fall to a partner's page. One
 * toast area serves the whole area.
 */
const parceirosRoute: RouteObject = {
  path: 'parceiros',
  element: (
    <ToastProvider>
      <Outlet />
    </ToastProvider>
  ),
  children: [
    {
      index: true,
      lazy: async () => ({ Component: (await import('../features/parceiros/ParceirosHomePage')).ParceirosHomePage }),
    },
    {
      path: 'cupons',
      lazy: async () => ({ Component: (await import('../features/parceiros/PartnerCouponsPage')).PartnerCouponsPage }),
    },
    {
      path: 'busca',
      lazy: async () => ({ Component: (await import('../features/parceiros/PartnerListPage')).PartnerListPage }),
    },
    {
      path: 'secao/:section',
      lazy: async () => ({ Component: (await import('../features/parceiros/PartnerListPage')).PartnerListPage }),
    },
    {
      path: ':id',
      lazy: async () => ({ Component: (await import('../features/parceiros/PartnerPage')).PartnerPage }),
    },
    {
      path: 'meu-espaco/:id',
      lazy: async () => ({ Component: (await import('../features/parceiros/MySpacePage')).MySpacePage }),
    },
    {
      path: 'novo-espaco/:section?',
      lazy: async () => ({ Component: (await import('../features/parceiros/NewSpacePage')).NewSpacePage }),
    },
    {
      path: 'moderacao/:id?',
      lazy: async () => ({ Component: (await import('../features/parceiros/ModerationPage')).ModerationPage }),
    },
  ],
};

/**
 * The Biblioteca (contracts/library/v1/), open to every member since 2026-12-29
 * (docs/decisions/2026-12-29-open-library.md). Each screen is its own chunk, loaded only by
 * whoever opens it.
 */
const bibliotecaRoute: RouteObject = {
  path: 'biblioteca',
  children: [
    { index: true, lazy: async () => ({ Component: (await import('../features/biblioteca/BibliotecaPage')).BibliotecaPage }) },
    { path: 'novo', lazy: async () => ({ Component: (await import('../features/biblioteca/writer/WriterPage')).WriterPage }) },
    { path: 'caderno', lazy: async () => ({ Component: (await import('../features/biblioteca/caderno/NotebookPage')).NotebookPage }) },
    { path: 'caderno/revisao', lazy: async () => ({ Component: (await import('../features/biblioteca/revisao/ReviewPage')).ReviewPage }) },
    { path: 'enviar', element: <Navigate to={bibliotecaPaths.newText} replace /> },
    { path: ':textId', lazy: async () => ({ Component: (await import('../features/biblioteca/TextPage')).TextPage }) },
    {
      path: ':textId/editar/:chapterId?',
      lazy: async () => ({ Component: (await import('../features/biblioteca/writer/WriterPage')).WriterPage }),
    },
  ],
};

/** The Foco reader: a page of its own outside the shell, behind the session and its gates. */
const readerRoute: RouteObject = {
  path: 'biblioteca/:textId/ler/:chapterId?',
  lazy: async () => {
    const { ReaderPage } = await import('../features/biblioteca/reader/ReaderPage');

    return {
      element: (
        <RequireSession>
          <ReaderPage />
          <SignedInGates />
        </RequireSession>
      ),
    };
  },
  errorElement: <RouteErrorPage />,
};

/**
 * The Academia OG, built but not routed in the published app yet: the entrance, the recorded
 * courses' course and lesson screens, «Enviar aula», the live class room, «Gestão › Academia»
 * behind the same admin and second-factor gates as «Gestão», and the Zoom live class page
 * until the live rooms replace it (the Academia's shared contract, 2026-12-31).
 */
const academiaAreaRoutes: RouteObject[] = [
  // The toasts of «Lembrar», «Me avise da próxima» and «Agendar aula».
  {
    path: 'academia',
    element: (
      <ToastProvider>
        <AcademiaPage />
      </ToastProvider>
    ),
  },
  // The recorded courses' course and lesson screens.
  cursosRoute,
  {
    path: academiaRoutePatterns.manage,
    element: (
      <RequireAdmin fallback={<NotFoundPage />}>
        <SecondFactorGate area="Gestão">
          <Outlet />
        </SecondFactorGate>
      </RequireAdmin>
    ),
    children: [
      {
        index: true,
        // Its own chunk, like the rest of «Gestão».
        lazy: async () => ({
          Component: (await import('../features/gestao/academia/GestaoAcademiaPage')).GestaoAcademiaPage,
        }),
      },
    ],
  },
  {
    path: academiaRoutePatterns.enviar,
    // Its own chunk: only a teacher who opens «Enviar aula» loads it; the converter is a further chunk.
    lazy: async () => ({ Component: (await import('../features/academia/cursos/enviar/EnviarAulaPage')).EnviarAulaPage }),
  },
  {
    path: liveClassRoute,
    // Its own chunk: only a person who opens a class loads the live page.
    lazy: async () => {
      const { LiveClassPage } = await import('../features/live/LiveClassPage');
      return { Component: LiveClassPage };
    },
  },
  // The Academia's own live class room (contracts/academy-live/v1/).
  liveRoomRoute,
];

/**
 * The sign-in, «Esqueci minha senha», «Definir senha», the forced password change and, behind the session, the shell with the home
 * page, «Perfil», the given areas, «Gestão» and «Dados». Every path is the app's own: none starts with `/session`,
 * `/admin`, `/academy`, `/profile`, `/home`, `/diaries`, `/discussions`, `/community`, `/partners`, `/access`, `/telemetry`, `/media`, `/voice` or `/library`, which the dev proxy and the hosting Worker send to og-lab-be
 * (`apiPathPattern`; `routes.test.tsx` holds it).
 */
function appRoutes(areas: readonly NavigationArea[], areaRoutes: readonly RouteObject[], overlay: ReactNode = null): RouteObject[] {
  return [
    // The public routes: the sign-in, the two pages of the e-mailed links and the legal texts.
    { path: 'entrar', element: <LoginPage />, errorElement: <RouteErrorPage /> },
    // Case-sensitive: hosting's no-store and the recovery page's own CSP match these exact
    // spellings (config/securityHeaders.ts), so no other case may render either page.
    { path: 'esqueci-senha', caseSensitive: true, element: <ForgotPasswordPage />, errorElement: <RouteErrorPage /> },
    { path: 'definir-senha', caseSensitive: true, element: <SetPasswordPage />, errorElement: <RouteErrorPage /> },
    // The privacy notice and the terms, signed in or out (LGPD, 2026-12-22).
    { path: 'privacidade', element: <LegalDocumentPage kind="privacy" />, errorElement: <RouteErrorPage /> },
    { path: 'termos', element: <LegalDocumentPage kind="terms" />, errorElement: <RouteErrorPage /> },
    {
      path: 'trocar-senha',
      element: (
        <RequireSession allowPendingPasswordChange>
          <ChangePasswordPage />
        </RequireSession>
      ),
      errorElement: <RouteErrorPage />,
    },
    readerRoute,
    {
      element: (
        <RequireSession>
          {/* The members' photos show in their avatars inside the app alone (profile v1, reading 15). */}
          <AvatarPhotoContext value={memberAvatarPhoto}>
            <AppShell
              areas={areas}
              sessionSlot={<SessionUser />}
              accountSlot={<AccountMenu />}
              overlay={
                <>
                  <SignedInGates />
                  {overlay}
                </>
              }
            />
          </AvatarPhotoContext>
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
        {
          path: 'comunidade/:tabId?',
          // Its own chunk: only a member who opens Comunidade loads it.
          lazy: async () => ({ Component: (await import('../features/comunidade/CommunityPage')).CommunityPage }),
        },
        {
          path: 'canais/:channelId?',
          // Its own chunk: only a member who opens Canais loads it.
          lazy: async () => ({ Component: (await import('../features/canais/CanaisPage')).CanaisPage }),
        },
        ...areaRoutes,
        discussoesRoute,
        parceirosRoute,
        bibliotecaRoute,
        gestaoRoute,
        dadosRoute,
        { path: '*', element: <NotFoundPage /> },
      ],
    },
  ];
}

/**
 * The app as published (decisions, 2026-12-08, 2026-12-10, 2026-12-14 and 2026-12-18, and
 * docs/decisions/2026-12-23-community.md and 2026-12-28-voice-channels.md): sign-in, the home
 * page, «Perfil», Discussões, Diários, Comunidade, Parceiros, Canais, «Gestão» and «Dados» for
 * admins, and in the menu «Início», «Discussões», «Diários», «Comunidade», «Parceiros» and
 * «Canais» as links and every other area "Em breve". No
 * Academia OG and no live class route.
 */
export const routes: RouteObject[] = appRoutes(comingSoonNavigationAreas, []);

/**
 * The same app with the Academia OG and the live class routed and in the menu: what the app
 * becomes when that area ships. Only the tests render it, so the area's code stays proven.
 */
export const academiaRoutes: RouteObject[] = appRoutes(
  navigationAreas,
  academiaAreaRoutes,
  // The live classes' in-app notice, only where the Academia is routed (decisions, 2026-12-31-academy-live-classes).
  <LiveReminderNotice />,
);
