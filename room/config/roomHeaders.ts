import { robotsDirective } from './crawlers.ts';
import { roomCsp } from './roomCsp.ts';

/**
 * Zoom's client runs in the room page itself, so the room keeps the camera, the microphone and
 * the screen for its own origin; it delegates them to no frame. The other powerful features
 * stay off, as on the app. The app must also delegate the three to the room's origin once the
 * live class is on (config/baseHeaders.ts, docs/decisions.md 2026-12-08).
 */
export const roomPermissionsPolicy =
  'camera=(self), microphone=(self), geolocation=(), display-capture=(self), payment=(), usb=()';

/**
 * The app's `fixedSecurityHeaders` (config/baseHeaders.ts) for the room, which the app's
 * config/duplicates.test.ts holds in step: the same values, without `X-Frame-Options: DENY`,
 * since the app frames the room (its CSP's `frame-ancestors` names the app origin instead), and
 * with the room's own Permissions-Policy.
 */
export const roomFixedHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': roomPermissionsPolicy,
  'X-Robots-Tag': robotsDirective,
} as const;

/** The app's HSTS (config/baseHeaders.ts): a year, with `includeSubDomains`, without `preload`. */
export const roomStrictTransportSecurity = 'max-age=31536000; includeSubDomains';

/** The room's headers for `vite preview` and, with HSTS, for hosting (`room/dist/_headers`). */
export function roomSecurityHeaders(appOrigin: string): Record<string, string> {
  return { 'Content-Security-Policy': roomCsp({ appOrigin }), ...roomFixedHeaders };
}

/**
 * The `_headers` file Cloudflare reads from the room's assets directory: every response carries
 * the room's CSP (only the app may frame it), the fixed headers, the crawler directive and HSTS.
 */
export function roomHeadersFile(appOrigin: string): string {
  const headers = { ...roomSecurityHeaders(appOrigin), 'Strict-Transport-Security': roomStrictTransportSecurity };

  return `${['/*', ...Object.entries(headers).map(([name, value]) => `  ${name}: ${value}`)].join('\n')}\n`;
}

/** The part of the bundler's plugin context the headers plugin uses. */
interface EmitContext {
  emitFile(file: { readonly type: 'asset'; readonly fileName: string; readonly source: string }): string;
}

/** Build only: writes `room/dist/_headers` from the same checked app origin as the CSP. */
export function roomHeadersPlugin(appOrigin: string) {
  return {
    name: 'oglab-room-hosting-headers',
    apply: 'build' as const,
    generateBundle(this: EmitContext) {
      this.emitFile({ type: 'asset', fileName: '_headers', source: roomHeadersFile(appOrigin) });
    },
  };
}
