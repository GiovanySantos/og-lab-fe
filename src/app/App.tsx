import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createBrowserRouter } from 'react-router';

import {
  createSupabaseAuthClient,
  createUnavailableAuthClient,
} from '../features/auth/authClient';
import { readAuthConfig } from '../features/auth/authConfig';
import { AuthProvider } from '../features/auth/AuthProvider';
import { initialSignedOutReason } from '../features/auth/sessionState';
import { connectSession } from '../lib/session';
import { createQueryClient } from './queryClient';
import { routes } from './routes';

const queryClient = createQueryClient();

const authConfig = readAuthConfig(import.meta.env);
const authClient =
  authConfig === null ? createUnavailableAuthClient() : createSupabaseAuthClient(authConfig);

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

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider client={authClient} startReason={startReason}>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>
  );
}
