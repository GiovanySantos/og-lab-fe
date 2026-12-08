import { fixedSecurityHeaders, strictTransportSecurity } from '../config/baseHeaders.ts';
import { apiPathPattern } from '../src/lib/apiPaths.ts';

/**
 * The hosting Worker's script (docs/infra.md, "API proxy"). Cloudflare runs it only for
 * og-lab-be's paths (`assets.run_worker_first` in wrangler.jsonc, from `apiPathPattern`): the
 * built files and the SPA's navigations are served as static assets, without it. It forwards each
 * request, as the browser sent it, to the `oglab-api` Worker through the `API` service binding,
 * naming the environment in `x-env-id` and the client's address in `X-Forwarded-For`.
 */

/** The part of a Cloudflare service binding (or of the assets binding) this script calls. */
export interface FetchBinding {
  fetch(request: Request): Promise<Response>;
}

/** The bindings and variables of wrangler.jsonc; optional, so a missing one fails closed. */
export interface Env {
  readonly API?: FetchBinding;
  readonly ASSETS?: FetchBinding;
  readonly ENV_ID?: string;
}

/** The environments og-lab-be knows, each with its own Supabase project. */
export const envIds: ReadonlySet<string> = new Set(['prod', 'beta']);

/** The header og-lab-be reads the environment from; never trusted from the browser. */
export const envIdHeader = 'x-env-id';

/** API answers are data, never documents: they load nothing and nothing frames them. */
export const apiResponseCsp = "default-src 'none'; frame-ancestors 'none'";

const apiPath = new RegExp(apiPathPattern);

export function isApiPath(pathname: string): boolean {
  return apiPath.test(pathname);
}

/** The same headers as the built files (`dist/_headers`), with a CSP for data. */
function withSecurityHeaders(response: Response): Response {
  // A fetched response's headers are immutable; this copy keeps the status, the body and every
  // header, each `Set-Cookie` included.
  const secured = new Response(response.body, response);

  for (const [name, value] of Object.entries(fixedSecurityHeaders)) {
    secured.headers.set(name, value);
  }
  secured.headers.set('Strict-Transport-Security', strictTransportSecurity);
  secured.headers.set('Content-Security-Policy', apiResponseCsp);
  return secured;
}

/** A failure with no detail: nothing about the bindings or og-lab-be reaches the browser. */
function failure(status: 404 | 502): Response {
  return withSecurityHeaders(new Response(null, { status, headers: { 'Cache-Control': 'no-store' } }));
}

/**
 * The request og-lab-be gets: the same method, URL, body, cookies and `Origin`, with `x-env-id`
 * set from the Worker's own variable (whatever the browser sent is dropped) and
 * `X-Forwarded-For` replaced by the address Cloudflare saw. Redirects go back to the browser.
 */
export function forwardedRequest(request: Request, envId: string): Request {
  const headers = new Headers(request.headers);

  headers.delete(envIdHeader);
  headers.set(envIdHeader, envId);

  const clientIp = request.headers.get('CF-Connecting-IP');
  if (clientIp === null) {
    headers.delete('X-Forwarded-For');
  } else {
    headers.set('X-Forwarded-For', clientIp);
  }

  return new Request(request, { headers, redirect: 'manual' });
}

export async function handleRequest(request: Request, env: Env): Promise<Response> {
  const { pathname } = new URL(request.url);

  // Only og-lab-be's paths should ever reach the script; anything else is the assets'.
  if (!isApiPath(pathname)) {
    return env.ASSETS === undefined ? failure(404) : env.ASSETS.fetch(request);
  }

  const { API: api, ENV_ID: envId } = env;
  if (api === undefined || envId === undefined || !envIds.has(envId)) {
    return failure(502);
  }

  try {
    return withSecurityHeaders(await api.fetch(forwardedRequest(request, envId)));
  } catch {
    return failure(502);
  }
}

export default {
  fetch: handleRequest,
};
