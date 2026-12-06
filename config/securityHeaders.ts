import { appCsp } from './appCsp.ts';
import { robotsDirective } from './crawlers.ts';

/**
 * The app's Content-Security-Policy for a built bundle (spec E4, versioned here): everything
 * from the app's own origin, images also from `data:`, and around it the two directives of
 * `appCsp`: only the room may be framed, and nothing may frame the app. No `'unsafe-inline'`,
 * `'unsafe-eval'` or wildcard (Q4 (a)); a test holds that.
 */
export function builtAppCsp(roomOrigin: string): string {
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
 * The app's headers for `vite preview`, which serves the built bundle; hosting copies the same
 * values later. The built app runs no inline script, so its CSP is the whole of E4.
 */
export function securityHeaders(roomOrigin: string): Record<string, string> {
  return { 'Content-Security-Policy': builtAppCsp(roomOrigin), ...fixedHeaders };
}

/**
 * The dev server's headers: the same, except that its CSP keeps only `appCsp`'s two directives,
 * since React Refresh needs an inline script there.
 */
export function devServerHeaders(roomOrigin: string): Record<string, string> {
  return { 'Content-Security-Policy': appCsp(roomOrigin), ...fixedHeaders };
}
