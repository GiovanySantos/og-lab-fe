/**
 * The paths that belong to og-lab-be on the app's own origin (spec L2): `/session`, `/admin`,
 * `/academy`, `/profile`, `/home`, `/diaries`, `/discussions`, `/community`, `/partners`, `/access`, `/telemetry`, `/media`, `/voice`, `/beta` and `/library`, alone or followed by `/` or `?`. The Vite proxy forwards exactly these, and no route
 * of the app may start with them (`routes.test.tsx`), so `/sessions`, `/administracao` and the
 * app's `/gestao` stay with the app. Plain text, so `vite.config.ts` can read it too.
 */
export const apiPathPattern = '^/(session|admin|academy|profile|home|diaries|discussions|community|partners|access|telemetry|media|voice|beta|library)(/|\\?|$)';
