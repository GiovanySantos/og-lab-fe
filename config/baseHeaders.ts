import { robotsDirective } from './crawlers.ts';

/**
 * The powerful features no page of the app's origin may use, nor delegate to a frame. Only the
 * microphone is the app's own, for the voice rooms of Canais, and never delegated to a frame
 * (docs/decisions/2026-12-28-voice-channels.md). Once the live class is turned on, the room (on
 * its own origin) needs the camera, the microphone and the screen, so this becomes
 * `camera=(self "<room origin>")`, `microphone=(self "<room origin>")` and
 * `display-capture=(self "<room origin>")`, together with the iframe's `allow` attribute
 * (docs/decisions.md, 2026-12-08).
 */
export const permissionsPolicy = 'camera=(), microphone=(self), geolocation=(), display-capture=(), payment=(), usb=()';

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
