import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router';

import { queryDefaults } from '../app/queryClient';
import { routes } from '../app/routes';
import type { AuthClient } from '../features/auth/authClient';
import { AuthProvider } from '../features/auth/AuthProvider';
import type { SessionState, SignedOutReason } from '../features/auth/sessionState';
import { connectSession } from '../lib/session';
import { createFakeAuthClient, testUser } from './testAuthClient';

interface RenderRouteOptions {
  /** With the fake client: start signed in (default) or signed out, without `restore()`. */
  readonly session?: 'signedIn' | 'signedOut';
  /** A real client starts in `restoring`, like the app at boot. */
  readonly authClient?: AuthClient;
  readonly startReason?: SignedOutReason;
}

/**
 * Renders the app's real routes at `path`, with a fresh query cache and no retries. By
 * default the person is signed in through a fake client, so screen tests stay synchronous.
 */
export function renderRoute(path: string, options: RenderRouteOptions = {}) {
  const { session = 'signedIn', startReason = 'initial' } = options;
  const authClient = options.authClient ?? createFakeAuthClient(session === 'signedIn');
  const initialState: SessionState | undefined =
    options.authClient !== undefined
      ? undefined
      : session === 'signedIn'
        ? { status: 'signedIn', user: testUser }
        : { status: 'signedOut', reason: startReason };
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { ...queryDefaults, retry: false } },
  });

  // Like App.tsx: connected before the first render.
  connectSession(authClient);
  render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider client={authClient} startReason={startReason} initialState={initialState}>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  );

  return { router, queryClient, authClient };
}
