import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createBrowserRouter } from 'react-router';

import { ErrorToastHost } from '../components/ErrorToast';
import { publicRoutes } from './publicRoutes';
import { createQueryClient } from './queryClient';

const queryClient = createQueryClient();
const router = createBrowserRouter(publicRoutes);

/**
 * The public pages' app (owner, 2026-12-11): loaded by `main.tsx` instead of `App` for an address
 * under `/public`, in its own chunk. It holds a query cache and the router, and nothing of the
 * members' app: no session client, no `AuthProvider`, no shell, so no request it sends carries a
 * token or a cookie, and it never asks for one (`src/lib/publicHttp.ts`).
 */
export function PublicApp() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <ErrorToastHost />
    </QueryClientProvider>
  );
}
