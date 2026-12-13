import { robotsDirective } from './crawlers.ts';

/** The powerful features no page of the app's origin may use, nor delegate to a frame. */
export const permissionsPolicy = permissionsPolicyFor(null);

/**
 * The same for a document that may frame the room: the camera, the microphone and the screen go
 * to exactly the room's origin, where the live class runs, together with the iframe's `allow`
 * attribute (docs/decisions.md, 2026-12-08 and 2026-12-13). A browser delegates only what the
 * page itself holds, hence `self`. Without a room they go to nobody.
 */
export function permissionsPolicyFor(roomOrigin: string | null): string {
  if (roomOrigin !== null && /[\s;,'"*()]/.test(roomOrigin)) {
    throw new Error('A delegated origin must be one origin, with no separator, quote or wildcard.');
  }

  const room = roomOrigin === null ? '()' : `(self "${roomOrigin}")`;

  return `camera=${room}, microphone=${room}, geolocation=(), display-capture=${room}, payment=(), usb=()`;
}

/**
 * What every response of the app's origin carries besides its CSP (spec E4, M7, T15), and the
 * crawler directive (config/crawlers.ts): the built files through `dist/_headers`, `vite
 * preview` and the dev server, and og-lab-be's answers through the hosting Worker
 * (worker/index.ts). Plain TypeScript with no Vite import, so the Worker can bundle it.
 * `Cross-Origin-Opener-Policy` keeps other origins' windows from holding a reference to the
 * app, and `Cross-Origin-Resource-Policy` keeps other origins from loading its files; there is
 * no `Cross-Origin-Embedder-Policy`, which would need the room and Zoom to opt in.
 */
export const fixedSecurityHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': permissionsPolicy,
  'X-Robots-Tag': robotsDirective,
} as const;

/**
 * HSTS for the hosted app only (never `vite preview`, which is plain http): a year, with
 * `includeSubDomains`, since every web host of the zone is https-only and the mail hosts (`send`,
 * `rsend`) serve no web traffic, and without `preload`, so the domain can still leave https if it
 * ever must (docs/infra.md; docs/decisions.md, 2026-12-09).
 */
export const strictTransportSecurity = 'max-age=31536000; includeSubDomains';
