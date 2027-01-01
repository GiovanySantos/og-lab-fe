/** The environments og-lab-be serves, each with its own database (docs/infra.md). */
export type AppEnvironment = 'prod' | 'beta';

/** The beta installation's host (wrangler.jsonc, `oglab-app-beta`). */
export const betaHost = 'beta.oglab.app.br';

/**
 * The environment this installation runs in, read from the page's host: `beta.oglab.app.br` is
 * beta, every other host is production, including the development server, whose mocks answer
 * for production. The Worker names the environment to og-lab-be in `x-env-id` on its own; this
 * is only for a screen that must name it in a query, such as «Gestão › Academia»'s meter.
 */
export function appEnvironmentOf(hostname: string): AppEnvironment {
  return hostname.toLowerCase() === betaHost ? 'beta' : 'prod';
}
