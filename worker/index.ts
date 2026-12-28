import { fixedSecurityHeaders, strictTransportSecurity } from '../config/baseHeaders.ts';
import { immutableAssetsCacheControl, securityHeaders } from '../config/securityHeaders.ts';
import { apiPathPattern } from '../src/lib/apiPaths.ts';
import { type BetaVariables, betaConfigPath, closedBetaFrom } from '../src/lib/betaConfig.ts';
import { legalConfigPath, legalControllerFrom, type LegalVariables } from '../src/lib/legalConfig.ts';
import { captchaConfigPath, isTurnstileSiteKey } from '../src/lib/turnstile.ts';

/**
 * The hosting Worker's script (docs/infra.md, "API proxy"). Cloudflare runs it only for
 * og-lab-be's paths (`assets.run_worker_first` in wrangler.jsonc, from `apiPathPattern`): the
 * built files and the SPA's navigations are served as static assets, without it. It forwards each
 * request, as the browser sent it, to the `oglab-api` Worker through the `API` service binding,
 * naming the environment in `x-env-id` and the client's address in `X-Forwarded-For`. It also
 * runs for `/assets/*`, so a hashed file that does not exist answers 404 instead of the SPA's
 * index.html cached for a year, for `/app-config/captcha`, which hands the recovery page the
 * environment's Turnstile site key, for `/app-config/legal`, who operates this installation, and
 * for `/app-config/beta`, whether the closed beta's strip and report show.
 */

/** The part of a Cloudflare service binding (or of the assets binding) this script calls. */
export interface FetchBinding {
  fetch(request: Request): Promise<Response>;
}

/** The bindings and variables of wrangler.jsonc; optional, so a missing one fails closed. */
export interface Env extends LegalVariables, BetaVariables {
  readonly API?: FetchBinding;
  readonly ASSETS?: FetchBinding;
  readonly ENV_ID?: string;
  /**
   * The Turnstile site key: public, the same in both environments (one widget covers both
   * hosts), set on each environment's Worker as a plain-text variable in Cloudflare's dashboard,
   * never in the repository (`keep_vars` in wrangler.jsonc keeps it across deploys; docs/infra.md).
   */
  readonly TURNSTILE_SITE_KEY?: string;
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
 * The public, read-only diaries API (`contracts/diaries/v1/`, «Public API, ready for keys»):
 * `/diaries/public` and below. Anyone may call it, so it is held apart from the member routes: it
 * never sees the reader's session and never answers with a cookie, a CORS grant or a cacheable
 * body, whatever og-lab-be sends.
 */
export function isPublicDiariesPath(pathname: string): boolean {
  return pathname === '/diaries/public' || pathname.startsWith('/diaries/public/');
}

/** The request headers that would tie a public read to an account: dropped before og-lab-be. */
export const droppedPublicRequestHeaders = ['Cookie', 'Authorization'] as const;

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
 * Removes what a public answer must never carry: any `Set-Cookie`, and every CORS header, so no
 * other site can read it from a browser (no CORS in v1; a keyed allow-list is a later version).
 */
function withoutPublicGrants(headers: Headers): void {
  headers.delete('Set-Cookie');
  for (const name of [...headers.keys()]) {
    if (name.toLowerCase().startsWith('access-control-')) {
      headers.delete(name);
    }
  }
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

  if (isPublicDiariesPath(pathname)) {
    withoutPublicGrants(secured.headers);
  }
  if (isSessionPath(pathname) || isPublicDiariesPath(pathname) || !secured.headers.has('Cache-Control')) {
    secured.headers.set('Cache-Control', 'no-store');
  }
  return secured;
}

/**
 * The headers of `dist/_headers` for a static file served through the script: the hashed files
 * under `/assets/`, which `run_worker_first` sends here, and, failing closed, any other path that
 * should never reach it (config/wrangler.test.ts). Cloudflare does not apply `_headers` to what
 * the script answers, so it sets them itself. The script cannot know the build's room origin, so
 * the CSP frames nothing, as the published build does (docs/infra.md, "API proxy"); a script or
 * a style is no document, so its CSP is moot anyway.
 */
function withAssetHeaders(response: Response, pathname: string): Response {
  return withHeaders(response, {
    ...securityHeaders(null),
    'Strict-Transport-Security': strictTransportSecurity,
    ...(pathname.startsWith('/assets/') ? { 'Cache-Control': immutableAssetsCacheControl } : {}),
  });
}

/** A failure with no detail: nothing about the bindings or og-lab-be reaches the browser. */
function failure(status: 404 | 405 | 502 | 503, pathname: string): Response {
  const response = withSecurityHeaders(new Response(null, { status }), pathname);

  // Whatever the path, a failure is never kept: a missing hashed file may exist after a deploy.
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

/** Vite's hashed files: every one exists in the build, and nothing under it is HTML. */
function isAssetPath(pathname: string): boolean {
  return pathname.startsWith('/assets/');
}

/**
 * A hashed file, or a 404 when the build has none of that name. The assets binding answers a
 * missing path with the SPA's index.html (`not_found_handling`), which must never be cached for
 * a year under a script's name; it is told apart by its HTML type, which no hashed file has. The
 * request goes without its conditional headers, so the answer is always the file itself and a
 * 304 can never confirm an index.html some cache kept under that name.
 */
async function serveAsset(request: Request, assets: FetchBinding, pathname: string): Promise<Response> {
  const headers = new Headers(request.headers);

  headers.delete('If-None-Match');
  headers.delete('If-Modified-Since');

  const response = await assets.fetch(new Request(request, { headers }));
  const type = response.headers.get('Content-Type') ?? '';

  if (!response.ok || type.toLowerCase().startsWith('text/html')) {
    await response.body?.cancel();
    return failure(404, pathname);
  }
  return withAssetHeaders(response, pathname);
}

/**
 * `GET /app-config/captcha`: `{ "siteKey": string }`, never cached, so a key changed in the
 * dashboard reaches the next visit. Without a well-formed key it answers a bare 503, and the
 * recovery page says the check could not load.
 */
function captchaConfig(request: Request, env: Env, pathname: string): Response {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return failure(405, pathname);
  }

  const siteKey = env.TURNSTILE_SITE_KEY?.trim();

  if (!isTurnstileSiteKey(siteKey)) {
    return failure(503, pathname);
  }

  const response = withSecurityHeaders(
    new Response(JSON.stringify({ siteKey }), { headers: { 'Content-Type': 'application/json' } }),
    pathname,
  );

  response.headers.set('Cache-Control', 'no-store');
  return response;
}

/**
 * `GET /app-config/legal`: `{ "controller": { name, document, address, dpoName, privacyEmail } }`
 * from the `LEGAL_*` variables, each `null` while unset, so the privacy notice and the terms name
 * whoever runs this installation (docs/infra.md). Never cached, like the site key.
 */
function legalConfig(request: Request, env: Env, pathname: string): Response {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return failure(405, pathname);
  }

  const response = withSecurityHeaders(
    new Response(JSON.stringify({ controller: legalControllerFrom(env) }), { headers: { 'Content-Type': 'application/json' } }),
    pathname,
  );

  response.headers.set('Cache-Control', 'no-store');
  return response;
}

/**
 * `GET /app-config/beta`: `{ "closedBeta": boolean }` from the `CLOSED_BETA` variable, on unless
 * it reads `off` (src/lib/betaConfig.ts). Never cached, so ending the beta in the dashboard
 * reaches the next visit.
 */
function betaConfig(request: Request, env: Env, pathname: string): Response {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return failure(405, pathname);
  }

  const response = withSecurityHeaders(
    new Response(JSON.stringify({ closedBeta: closedBetaFrom(env) }), { headers: { 'Content-Type': 'application/json' } }),
    pathname,
  );

  response.headers.set('Cache-Control', 'no-store');
  return response;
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
 * (`droppedAddressHeaders`) removed. On the public diaries API the `Cookie` and `Authorization`
 * are removed too (`droppedPublicRequestHeaders`). Redirects go back to the browser.
 */
export function forwardedRequest(request: Request, envId: string): Request {
  const headers = new Headers(request.headers);

  headers.delete(envIdHeader);
  headers.set(envIdHeader, envId);
  for (const name of droppedAddressHeaders) {
    headers.delete(name);
  }

  if (isPublicDiariesPath(new URL(request.url).pathname)) {
    for (const name of droppedPublicRequestHeaders) {
      headers.delete(name);
    }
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

  if (pathname === captchaConfigPath) {
    return captchaConfig(request, env, pathname);
  }
  if (pathname === legalConfigPath) {
    return legalConfig(request, env, pathname);
  }
  if (pathname === betaConfigPath) {
    return betaConfig(request, env, pathname);
  }
  if (isAssetPath(pathname)) {
    return env.ASSETS === undefined ? failure(404, pathname) : serveAsset(request, env.ASSETS, pathname);
  }
  // Only og-lab-be's paths should reach the script past this point; anything else is the assets'.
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
    const response = await api.fetch(forwardedRequest(request, envId));

    // The voice room's socket (contracts/voice/v1, readings chosen 9): the 101 carries the
    // WebSocket itself, which a copy of the response would lose, so it goes back untouched.
    return response.status === 101 ? response : withSecurityHeaders(response, pathname);
  } catch {
    return failure(502, pathname);
  }
}

export default {
  fetch: handleRequest,
};
