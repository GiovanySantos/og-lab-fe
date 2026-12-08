import type { Plugin } from 'vite';

import { setPasswordPath } from '../src/features/auth/authPaths.ts';

import { appCsp } from './appCsp.ts';
import { fixedSecurityHeaders, strictTransportSecurity } from './baseHeaders.ts';

/**
 * Trusted Types with no policy at all: no string reaches an HTML or script sink (`innerHTML`,
 * `script.src`, `eval`), so a DOM XSS has nowhere to land. React 19 and react-router never
 * write to one; a browser run of the built app showed no violation (docs/decisions.md,
 * 2026-12-08). Only in the built app: the dev server's React Refresh needs an inline script.
 */
export const trustedTypesDirectives = ["require-trusted-types-for 'script'", "trusted-types 'none'"] as const;

/**
 * The app's Content-Security-Policy for a built bundle (spec E4, versioned here): everything
 * from the app's own origin, images also from `data:`, and around it the two directives of
 * `appCsp`: only the room may be framed (nothing, with no room origin), and nothing may frame
 * the app. No `'unsafe-inline'`,
 * `'unsafe-eval'` or wildcard (Q4 (a)); a test holds that.
 */
export function builtAppCsp(roomOrigin: string | null): string {
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    appCsp(roomOrigin),
    "base-uri 'none'",
    "form-action 'self'",
    "object-src 'none'",
    ...trustedTypesDirectives,
  ].join('; ');
}

/** Re-exported for the hosting headers' callers; defined with the Worker's in baseHeaders.ts. */
export { strictTransportSecurity };

/**
 * The app's headers for `vite preview`, which serves the built bundle, and for hosting, which
 * reads them from `dist/_headers` (`hostingHeadersFile`). The built app runs no inline script,
 * so its CSP is the whole of E4.
 */
export function securityHeaders(roomOrigin: string | null): Record<string, string> {
  return { 'Content-Security-Policy': builtAppCsp(roomOrigin), ...fixedSecurityHeaders };
}

/**
 * The dev server's headers: the same, except that its CSP keeps only `appCsp`'s two directives,
 * since React Refresh needs an inline script there.
 */
export function devServerHeaders(roomOrigin: string | null): Record<string, string> {
  return { 'Content-Security-Policy': appCsp(roomOrigin), ...fixedSecurityHeaders };
}

/**
 * Pages whose address carries a one-time token: no cache may keep them. `/definir-senha` opens
 * with the e-mailed `token_hash` (`contracts/session/v1/README.md`, «E-mail links»); the `/*`
 * block's `Referrer-Policy: no-referrer` already keeps it out of every `Referer`.
 */
export const noStorePagePaths = [setPasswordPath] as const;

/** Vite's hashed files never change under the same name, so browsers keep them a year. */
export const immutableAssetsCacheControl = 'public, max-age=31536000, immutable';

/**
 * The `_headers` file Cloudflare Workers static assets reads from the assets directory: every
 * response carries the security headers, the crawler directive and HSTS, the hashed files
 * under `/assets/` are cached for good, and the token pages are never cached. One source with
 * `vite preview` (docs/infra.md).
 */
export function hostingHeadersFile(roomOrigin: string | null): string {
  const everyResponse = { ...securityHeaders(roomOrigin), 'Strict-Transport-Security': strictTransportSecurity };
  const block = (path: string, headers: Readonly<Record<string, string>>) =>
    [path, ...Object.entries(headers).map(([name, value]) => `  ${name}: ${value}`)].join('\n');

  return `${[
    block('/*', everyResponse),
    block('/assets/*', { 'Cache-Control': immutableAssetsCacheControl }),
    ...noStorePagePaths.map((path) => block(path, { 'Cache-Control': 'no-store' })),
  ].join('\n\n')}\n`;
}

/** The part of the bundler's plugin context the headers plugin uses. */
interface EmitContext {
  emitFile(file: { readonly type: 'asset'; readonly fileName: string; readonly source: string }): string;
}

/** Build only: writes `dist/_headers` from the same checked room origin as the CSP. */
export function hostingHeadersPlugin(roomOrigin: string | null) {
  return {
    name: 'oglab-hosting-headers',
    apply: 'build',
    generateBundle(this: EmitContext) {
      this.emitFile({ type: 'asset', fileName: '_headers', source: hostingHeadersFile(roomOrigin) });
    },
  } satisfies Plugin;
}
