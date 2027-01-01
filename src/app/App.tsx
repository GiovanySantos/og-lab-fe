import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createBrowserRouter } from 'react-router';

import { ErrorToastHost } from '../components/ErrorToast';
import { createSessionClient } from '../features/auth/authClient';
import { readLiveRoomOrigin } from '../features/auth/authConfig';
import { AuthProvider } from '../features/auth/AuthProvider';
import { initialSignedOutReason } from '../features/auth/sessionState';
import type { MeetingClientFactory } from '../features/live/meetingClient';
import { MeetingClientContext } from '../features/live/meetingClientContext';
import { roomMeetingClientFactory } from '../features/live/roomMeetingClient';
import { connectSession } from '../lib/session';
import { createQueryClient } from './queryClient';
import { routesForHost } from './academiaPreview';
import { academiaRoutes, routes } from './routes';

const queryClient = createQueryClient();

// The session lives behind og-lab-be's `/session` routes; the app holds no Supabase value.
const authClient = createSessionClient();

// The room's origin, checked once; without one the live page sends no join (state 9).
const roomClient = roomMeetingClientFactory(
  readLiveRoomOrigin(import.meta.env, window.location.origin),
);

// Before the first render, outside React: a child's query may run before any parent effect.
connectSession(authClient);

const startReason = initialSignedOutReason();
// The beta tries the Academia OG before it ships (docs/decisions/2027-01-01-academia-on-beta.md).
const router = createBrowserRouter(routesForHost(window.location.hostname, routes, academiaRoutes));

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    connectSession(null);
    authClient.dispose();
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
          <ErrorToastHost />
        </MeetingClientContext>
      </AuthProvider>
    </QueryClientProvider>
  );
}
