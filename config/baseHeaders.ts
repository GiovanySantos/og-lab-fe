import { robotsDirective } from './crawlers.ts';

/**
 * What every response of the app's origin carries besides its CSP (spec E4, M7, T15), and the
 * crawler directive (config/crawlers.ts): the built files through `dist/_headers`, `vite
 * preview` and the dev server, and og-lab-be's answers through the hosting Worker
 * (worker/index.ts). Plain TypeScript with no Vite import, so the Worker can bundle it.
 */
export const fixedSecurityHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': robotsDirective,
} as const;

/**
 * HSTS for the hosted app only (never `vite preview`, which is plain http): a year, without
 * `includeSubDomains` or `preload`, so no other host of the zone is bound to https by the app
 * and the domain can still leave https if it ever must (docs/infra.md).
 */
export const strictTransportSecurity = 'max-age=31536000';
