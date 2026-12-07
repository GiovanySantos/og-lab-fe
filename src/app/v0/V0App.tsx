import { RouterProvider, createBrowserRouter } from 'react-router';

import { v0Routes } from './v0Routes';

const router = createBrowserRouter(v0Routes);

/**
 * The v0's whole app: only the router. No query client, session or meeting client, since the
 * v0 talks to no backend (decisions, 2026-12-07).
 */
export function V0App() {
  return <RouterProvider router={router} />;
}
