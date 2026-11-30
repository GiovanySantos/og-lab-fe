import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createBrowserRouter } from 'react-router';

import {
  createSupabaseAuthClient,
  createUnavailableAuthClient,
} from '../features/auth/authClient';
import { readAuthConfig, readLiveRoomOrigin } from '../features/auth/authConfig';
import { AuthProvider } from '../features/auth/AuthProvider';
import { initialSignedOutReason } from '../features/auth/sessionState';
import type { MeetingClientFactory } from '../features/live/meetingClient';
import { MeetingClientContext } from '../features/live/meetingClientContext';
import { roomMeetingClientFactory } from '../features/live/roomMeetingClient';
import { connectSession } from '../lib/session';
import { createQueryClient } from './queryClient';
import { routes } from './routes';

const queryClient = createQueryClient();

const authConfig = readAuthConfig(import.meta.env);
const authClient =
  authConfig === null ? createUnavailableAuthClient() : createSupabaseAuthClient(authConfig);

// The room's origin, checked once; without one the live page sends no join (state 9).
const roomClient = roomMeetingClientFactory(
  readLiveRoomOrigin(import.meta.env, window.location.origin),
);

// Before the first render, outside React: a child's query may run before any parent effect.
connectSession(authClient);

const startReason = initialSignedOutReason();
const router = createBrowserRouter(routes);

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    connectSession(null);
    void authClient.dispose();
  });
}

interface AppProps {
  /** Development only: the fake meeting client that `?meeting=` asks for. */
  readonly meetingClient?: MeetingClientFactory | undefined;
}

export function App({ meetingClient }: AppProps) {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider client={authClient} startReason={startReason}>
        <MeetingClientContext value={meetingClient ?? roomClient}>
          <RouterProvider router={router} />
        </MeetingClientContext>
      </AuthProvider>
    </QueryClientProvider>
  );
}
