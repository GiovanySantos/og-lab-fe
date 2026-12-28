import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { msw } from 'msw/vite';
import { type ConfigEnv, type ProxyOptions, loadEnv } from 'vite';
import { type ViteUserConfig, defineConfig } from 'vitest/config';

import { checkedLiveRoomOrigin, publicEnvGuard, publicEnvPrefix } from './config/publicEnv.ts';
import { devServerHeaders, hostingHeadersPlugin, securityHeaders } from './config/securityHeaders.ts';
import { apiPathPattern } from './src/lib/apiPaths.ts';

// From the string, so Vitest's jsdom URL never reaches node:url.
const appDir = dirname(fileURLToPath(import.meta.url));

export const appHost = '127.0.0.1';
export const appPort = 5173;

/** og-lab-be's dev server: every API route (`apiPathPattern`). */
export const devApiTarget = 'http://127.0.0.1:3000';

/**
 * The one proxy key (spec L2), a regular expression because it starts with `^`: `/session`,
 * `/admin`, `/academy`, `/profile` and `/home`, alone or followed by `/` or `?`, so `/sessions`, `/administracao`
 * and the app's own `/gestao` stay with the app.
 */
export const apiProxyKey = apiPathPattern;

/**
 * The browser sees one origin: the backend gets the request as sent, with the app's own
 * `Origin` (`changeOrigin: false`) and no `X-Forwarded-*` header (`xfwd: false`); `ws` carries the voice room's socket.
 */
export const apiProxy: Record<string, ProxyOptions> = {
  [apiProxyKey]: { target: devApiTarget, changeOrigin: false, xfwd: false, ws: true },
};

/** Font files are never inlined as `data:` URLs, which the CSP's `font-src 'self'` refuses. */
export function inlineLimit(filePath: string): boolean | undefined {
  return /\.(?:woff2?|ttf|otf|eot)$/i.test(filePath) ? false : undefined;
}

/**
 * The app is `http://127.0.0.1:5173` on the dev server and on `vite preview` alike, with
 * `strictPort` so a taken port fails instead of moving the origin the room and the backend's
 * `APP_ORIGIN` trust (spec L4, N4). Its CSP frames only the checked room origin, or nothing in
 * a build without one; a build also writes that CSP into `dist/_headers` for hosting. `preview`
 * inherits the proxy (`preview.proxy` defaults to `server.proxy`) and sends the whole E4 policy.
 */
export function appViteConfig({ command, mode }: ConfigEnv): ViteUserConfig {
  const roomOrigin = checkedLiveRoomOrigin(loadEnv(mode, appDir, publicEnvPrefix), command);

  return {
    plugins: [
      // Fails the build, the dev server and Vitest on a wrong VITE_ variable (spec criterion 18).
      publicEnvGuard(),
      react(),
      tailwindcss(),
      // Build only: dist/_headers, the headers hosting sends, from the same room origin.
      hostingHeadersPlugin(roomOrigin),
      // Serves the mock Service Worker script in development only; builds never ship it.
      { ...msw({ mode: 'worker-only' }), apply: 'serve' },
    ],
    server: {
      host: appHost,
      port: appPort,
      strictPort: true,
      headers: devServerHeaders(roomOrigin),
      proxy: apiProxy,
    },
    preview: {
      host: appHost,
      port: appPort,
      strictPort: true,
      headers: securityHeaders(roomOrigin),
    },
    build: {
      assetsInlineLimit: inlineLimit,
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}', 'config/**/*.test.ts', 'worker/**/*.test.ts'],
      restoreMocks: true,
      // `npm run test:coverage` (CI and `check`) fails below these floors. Mocks, test helpers
      // and the browser-only entry points are not production code under test.
      coverage: {
        provider: 'v8',
        include: ['src/**/*.{ts,tsx}', 'worker/**/*.ts'],
        exclude: ['src/**/*.test.{ts,tsx}', 'worker/**/*.test.ts', 'src/test/**', 'src/mocks/**', 'src/main.tsx', 'src/env.d.ts'],
        reporter: ['text-summary'],
        thresholds: { lines: 95, statements: 95, functions: 95, branches: 90 },
      },
    },
  };
}

export default defineConfig(appViteConfig);
