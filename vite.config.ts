import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { msw } from 'msw/vite';
import { type ConfigEnv, loadEnv } from 'vite';
import { type ViteUserConfig, defineConfig } from 'vitest/config';

import { appCsp } from './config/appCsp.ts';
import { checkedLiveRoomOrigin, publicEnvGuard, publicEnvPrefix } from './config/publicEnv.ts';

// From the string, so Vitest's jsdom URL never reaches node:url.
const appDir = dirname(fileURLToPath(import.meta.url));

export const appHost = '127.0.0.1';
export const appPort = 5173;

/** og-lab-be's dev server, which answers the live endpoints against the local Supabase. */
export const devApiTarget = 'http://127.0.0.1:3000';

/**
 * The app's dev server is `http://127.0.0.1:5173`, with `strictPort` so a taken port fails
 * instead of moving the origin the room trusts (spec L4). Its CSP frames only the checked
 * room origin. `/academy` goes to the backend whenever MSW lets a request through, which it
 * does for the live endpoints against the local Supabase.
 */
export function appViteConfig({ command, mode }: ConfigEnv): ViteUserConfig {
  const roomOrigin = checkedLiveRoomOrigin(loadEnv(mode, appDir, publicEnvPrefix), command);

  return {
    plugins: [
      // Fails the build, the dev server and Vitest on a wrong VITE_ variable (spec criterion 18).
      publicEnvGuard(),
      react(),
      tailwindcss(),
      // Serves the mock Service Worker script in development only; builds never ship it.
      { ...msw({ mode: 'worker-only' }), apply: 'serve' },
    ],
    server: {
      host: appHost,
      port: appPort,
      strictPort: true,
      headers: { 'Content-Security-Policy': appCsp(roomOrigin) },
      proxy: { '/academy': devApiTarget },
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}', 'config/**/*.test.ts'],
      restoreMocks: true,
    },
  };
}

export default defineConfig(appViteConfig);
