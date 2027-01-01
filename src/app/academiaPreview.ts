import type { RouteObject } from 'react-router';

/**
 * The closed beta's own host (wrangler.jsonc, `env.beta`), where the Academia OG is tried before
 * it ships (docs/decisions/2027-01-01-academia-on-beta.md).
 */
export const betaHost = 'beta.oglab.app.br';

/**
 * The routes the app runs on `hostname`: on the beta's host, the app with the Academia OG and its
 * live classes routed and in the menu, so they can be tried with real accounts and a real room;
 * anywhere else, the app as published. The publishing change replaces this choice.
 */
export function routesForHost(
  hostname: string,
  published: RouteObject[],
  withAcademia: RouteObject[],
): RouteObject[] {
  return hostname === betaHost ? withAcademia : published;
}
