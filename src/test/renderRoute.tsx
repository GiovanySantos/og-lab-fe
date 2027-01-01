import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { type RouteObject, RouterProvider, createMemoryRouter } from 'react-router';

import { mutationDefaults, queryDefaults } from '../app/queryClient';
import { ErrorToastHost } from '../components/ErrorToast';
import { academiaRoutes, routes } from '../app/routes';
import type { AuthClient } from '../features/auth/authClient';
import { AuthProvider } from '../features/auth/AuthProvider';
import type { SessionState, SignedOutReason } from '../features/auth/sessionState';
import type { MeetingClientFactory } from '../features/live/meetingClient';
import { VoiceDevicesContext } from '../features/canais/room/voiceDevicesContext';
import type { VoiceDevices } from '../features/canais/room/voiceConnection';
import { MeetingClientContext } from '../features/live/meetingClientContext';
import { connectSession } from '../lib/session';
import { fakeDevices } from './fakeVoiceDevices';
import { LiveDevicesContext } from '../features/academia/aoVivo/room/liveDevicesContext';
import type { LiveDevices } from '../features/academia/aoVivo/room/liveDevices';
import { fakeLiveDevices } from './fakeLiveDevices';
import { createFakeAuthClient, testAdmin, testUser } from './testAuthClient';

interface RenderRouteOptions {
  /**
   * With the fake client: signed in as the student (default) or the admin, or signed out,
   * without `restore()`.
   */
  readonly session?: 'signedIn' | 'admin' | 'signedOut';
  /** A real client starts in `restoring`, like the app at boot. */
  readonly authClient?: AuthClient;
  readonly startReason?: SignedOutReason;
  /** The live page's meeting client; none by default, like an app without a room origin. */
  readonly meetingClient?: MeetingClientFactory | null;
  /** The browser's side of «Canais»: stand-ins by default, so no test opens a real socket. */
  readonly voiceDevices?: VoiceDevices;
  /** The browser's side of the Academia's live class room: stand-ins by default. */
  readonly liveDevices?: LiveDevices;
  /** The route table: the published app's by default. */
  readonly routeTable?: RouteObject[];
}

function initialStateOf(session: 'signedIn' | 'admin' | 'signedOut', startReason: SignedOutReason): SessionState {
  if (session === 'signedOut') {
    return { status: 'signedOut', reason: startReason };
  }
  return { status: 'signedIn', user: session === 'admin' ? testAdmin : testUser };
}

/**
 * Renders the app's real routes (the published table unless `routeTable` says otherwise) at `path`, with a fresh query cache and no retries. By
 * default the person is signed in through a fake client, so screen tests stay synchronous.
 */
export function renderRoute(path: string, options: RenderRouteOptions = {}) {
  const { session = 'signedIn', startReason = 'initial', meetingClient = null, routeTable = routes } = options;
  const person = session === 'signedOut' ? null : session === 'admin' ? 'admin' : 'student';
  const authClient = options.authClient ?? createFakeAuthClient(person);
  const initialState = options.authClient === undefined ? initialStateOf(session, startReason) : undefined;
  const router = createMemoryRouter(routeTable, { initialEntries: [path] });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { ...queryDefaults, retry: false }, mutations: mutationDefaults },
  });

  // Like App.tsx: connected before the first render.
  connectSession(authClient);
  render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider client={authClient} startReason={startReason} initialState={initialState}>
        <MeetingClientContext value={meetingClient}>
          <VoiceDevicesContext value={options.voiceDevices ?? fakeDevices()}>
            <LiveDevicesContext value={options.liveDevices ?? fakeLiveDevices()}>
              <RouterProvider router={router} />
              <ErrorToastHost />
            </LiveDevicesContext>
          </VoiceDevicesContext>
        </MeetingClientContext>
      </AuthProvider>
    </QueryClientProvider>,
  );

  return { router, queryClient, authClient };
}

/**
 * `renderRoute` with the Academia OG and the live class routed (`academiaRoutes`): that area is
 * built but not published yet, and its tests, and the auth flows that land in it, run here.
 */
export function renderAcademiaRoute(path: string, options: Omit<RenderRouteOptions, 'routeTable'> = {}) {
  return renderRoute(path, { ...options, routeTable: academiaRoutes });
}
