import type { Plugin } from 'vite';

import { appCsp } from './appCsp.ts';
import { robotsDirective } from './crawlers.ts';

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
  ].join('; ');
}

/**
 * What every app response carries besides its CSP (spec E4, M7, T15), and the crawler
 * directive (config/crawlers.ts), which hosting also sends on every response, media included.
 */
const fixedHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': robotsDirective,
} as const;

/**
 * The app's headers for `vite preview`, which serves the built bundle, and for hosting, which
 * reads them from `dist/_headers` (`hostingHeadersFile`). The built app runs no inline script,
 * so its CSP is the whole of E4.
 */
export function securityHeaders(roomOrigin: string | null): Record<string, string> {
  return { 'Content-Security-Policy': builtAppCsp(roomOrigin), ...fixedHeaders };
}

/**
 * The dev server's headers: the same, except that its CSP keeps only `appCsp`'s two directives,
 * since React Refresh needs an inline script there.
 */
export function devServerHeaders(roomOrigin: string | null): Record<string, string> {
  return { 'Content-Security-Policy': appCsp(roomOrigin), ...fixedHeaders };
}

/**
 * HSTS for the hosted app only (never `vite preview`, which is plain http): a year, without
 * `includeSubDomains` or `preload`, so no other host of the zone is bound to https by the app
 * and the domain can still leave https if it ever must (docs/infra.md).
 */
export const strictTransportSecurity = 'max-age=31536000';

/** Vite's hashed files never change under the same name, so browsers keep them a year. */
export const immutableAssetsCacheControl = 'public, max-age=31536000, immutable';

/**
 * The `_headers` file Cloudflare Workers static assets reads from the assets directory: every
 * response carries the security headers, the crawler directive and HSTS, and the hashed files
 * under `/assets/` are cached for good. One source with `vite preview` (docs/infra.md).
 */
export function hostingHeadersFile(roomOrigin: string | null): string {
  const everyResponse = { ...securityHeaders(roomOrigin), 'Strict-Transport-Security': strictTransportSecurity };
  const block = (path: string, headers: Readonly<Record<string, string>>) =>
    [path, ...Object.entries(headers).map(([name, value]) => `  ${name}: ${value}`)].join('\n');

  return `${[block('/*', everyResponse), block('/assets/*', { 'Cache-Control': immutableAssetsCacheControl })].join('\n\n')}\n`;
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
