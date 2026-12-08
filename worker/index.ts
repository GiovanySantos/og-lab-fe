import { fixedSecurityHeaders, strictTransportSecurity } from '../config/baseHeaders.ts';
import { immutableAssetsCacheControl, securityHeaders } from '../config/securityHeaders.ts';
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

/** The session routes carry tokens: no cache may ever keep their answers, whatever og-lab-be says. */
function isSessionPath(pathname: string): boolean {
  return pathname === '/session' || pathname.startsWith('/session/');
}

/**
 * A copy with `headers` set: a fetched response's headers are immutable. It keeps the status,
 * the body and every other header, each `Set-Cookie` included.
 */
function withHeaders(response: Response, headers: Readonly<Record<string, string>>): Response {
  const copy = new Response(response.body, response);

  for (const [name, value] of Object.entries(headers)) {
    copy.headers.set(name, value);
  }
  return copy;
}

/**
 * The same headers as the built files (`dist/_headers`), with a CSP for data, and
 * `Cache-Control: no-store` when og-lab-be set none, and always on `/session`.
 */
function withSecurityHeaders(response: Response, pathname: string): Response {
  const secured = withHeaders(response, {
    ...fixedSecurityHeaders,
    'Strict-Transport-Security': strictTransportSecurity,
    'Content-Security-Policy': apiResponseCsp,
  });

  if (isSessionPath(pathname) || !secured.headers.has('Cache-Control')) {
    secured.headers.set('Cache-Control', 'no-store');
  }
  return secured;
}

/**
 * The headers of `dist/_headers` for a static file, should one ever be served through the
 * script: `run_worker_first` keeps every path but og-lab-be's away from it
 * (config/wrangler.test.ts), so this only fails closed. The script cannot know the build's room origin, so the CSP frames
 * nothing, as the published build does (docs/infra.md, "API proxy").
 */
function withAssetHeaders(response: Response, pathname: string): Response {
  return withHeaders(response, {
    ...securityHeaders(null),
    'Strict-Transport-Security': strictTransportSecurity,
    ...(pathname.startsWith('/assets/') ? { 'Cache-Control': immutableAssetsCacheControl } : {}),
  });
}

/** A failure with no detail: nothing about the bindings or og-lab-be reaches the browser. */
function failure(status: 404 | 502, pathname: string): Response {
  return withSecurityHeaders(new Response(null, { status }), pathname);
}

/**
 * Client-supplied address headers other than `X-Forwarded-For`, which is overwritten: none may
 * reach og-lab-be, where one could pass for the client's address. `CF-Connecting-IP` stays, as
 * Cloudflare sets it and a client cannot.
 */
export const droppedAddressHeaders = ['Forwarded', 'X-Real-IP', 'True-Client-IP', 'X-Client-IP'] as const;

/**
 * The request og-lab-be gets: the same method, URL, body, cookies and `Origin`, with `x-env-id`
 * set from the Worker's own variable (whatever the browser sent is dropped),
 * `X-Forwarded-For` replaced by the address Cloudflare saw and the other address headers
 * (`droppedAddressHeaders`) removed. Redirects go back to the browser.
 */
export function forwardedRequest(request: Request, envId: string): Request {
  const headers = new Headers(request.headers);

  headers.delete(envIdHeader);
  headers.set(envIdHeader, envId);
  for (const name of droppedAddressHeaders) {
    headers.delete(name);
  }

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
    return env.ASSETS === undefined
      ? failure(404, pathname)
      : withAssetHeaders(await env.ASSETS.fetch(request), pathname);
  }

  const { API: api, ENV_ID: envId } = env;
  if (api === undefined || envId === undefined || !envIds.has(envId)) {
    return failure(502, pathname);
  }

  try {
    return withSecurityHeaders(await api.fetch(forwardedRequest(request, envId)), pathname);
  } catch {
    return failure(502, pathname);
  }
}

export default {
  fetch: handleRequest,
};
