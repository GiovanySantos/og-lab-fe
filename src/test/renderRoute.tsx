import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router';

import { mutationDefaults, queryDefaults } from '../app/queryClient';
import { appRoutes } from '../app/routes';
import type { AuthClient } from '../features/auth/authClient';
import { AuthProvider } from '../features/auth/AuthProvider';
import type { SessionState, SignedOutReason } from '../features/auth/sessionState';
import type { MeetingClientFactory } from '../features/live/meetingClient';
import { MeetingClientContext } from '../features/live/meetingClientContext';
import { connectSession } from '../lib/session';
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
  /** The Academia OG is released here, as everywhere but production. */
  readonly academia?: boolean;
}

function initialStateOf(session: 'signedIn' | 'admin' | 'signedOut', startReason: SignedOutReason): SessionState {
  if (session === 'signedOut') {
    return { status: 'signedOut', reason: startReason };
  }
  return { status: 'signedIn', user: session === 'admin' ? testAdmin : testUser };
}

/**
 * Renders the app's real routes at `path`, with a fresh query cache and no retries. By
 * default the person is signed in through a fake client, so screen tests stay synchronous.
 */
export function renderRoute(path: string, options: RenderRouteOptions = {}) {
  const { session = 'signedIn', startReason = 'initial', meetingClient = null, academia = true } = options;
  const person = session === 'signedOut' ? null : session === 'admin' ? 'admin' : 'student';
  const authClient = options.authClient ?? createFakeAuthClient(person);
  const initialState = options.authClient === undefined ? initialStateOf(session, startReason) : undefined;
  const router = createMemoryRouter(appRoutes(academia), { initialEntries: [path] });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { ...queryDefaults, retry: false }, mutations: mutationDefaults },
  });

  // Like App.tsx: connected before the first render.
  connectSession(authClient);
  render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider client={authClient} startReason={startReason} initialState={initialState}>
        <MeetingClientContext value={meetingClient}>
          <RouterProvider router={router} />
        </MeetingClientContext>
      </AuthProvider>
    </QueryClientProvider>,
  );

  return { router, queryClient, authClient };
}