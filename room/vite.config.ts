import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { type ConfigEnv, loadEnv } from 'vite';
import { type ViteUserConfig, defineConfig } from 'vitest/config';

import { robotsDirective } from './config/crawlers.ts';
import { publicEnvPrefix } from './config/publicChecks.ts';
import { roomCsp } from './config/roomCsp.ts';
import { roomHeadersPlugin, roomSecurityHeaders } from './config/roomHeaders.ts';
import { checkedAppOrigin, roomEnvGuard } from './config/roomEnv.ts';

// From the string, so Vitest's jsdom URL never reaches node:url.
const roomDir = dirname(fileURLToPath(import.meta.url));

export const roomHost = '127.0.0.1';
export const roomPort = 5174;

/**
 * The room's own origin is `http://127.0.0.1:5174` on the dev server and on `vite preview`
 * alike, with `strictPort` so a taken port fails instead of moving it (spec L4, N4). Preview
 * sends the same policy without the dev server's socket. In production the room's headers are
 * written to `room/dist/_headers` from the same checked origin (config/roomHeaders.ts).
 */
export function roomViteConfig({ command, mode }: ConfigEnv): ViteUserConfig {
  const appOrigin = checkedAppOrigin(loadEnv(mode, roomDir, publicEnvPrefix), command);
  const csp = roomCsp({
    appOrigin,
    devSocket: `ws://${roomHost}:${String(roomPort)}`,
    // For the browser spike only: ROOM_CSP_EVAL=wasm tries 'wasm-unsafe-eval' on the dev server.
    evalSource: process.env['ROOM_CSP_EVAL'] === 'wasm' ? "'wasm-unsafe-eval'" : undefined,
  });

  return {
    root: roomDir,
    envDir: roomDir,
    // Fails the dev server, Vitest and the build on a wrong VITE_ variable (spec criterion 18).
    plugins: [roomEnvGuard(), roomHeadersPlugin(appOrigin)],
    server: {
      host: roomHost,
      port: roomPort,
      strictPort: true,
      headers: { 'Content-Security-Policy': csp, 'X-Robots-Tag': robotsDirective },
    },
    preview: {
      host: roomHost,
      port: roomPort,
      strictPort: true,
      headers: roomSecurityHeaders(appOrigin),
    },
    build: {
      rolldownOptions: {
        input: {
          index: join(roomDir, 'index.html'),
          left: join(roomDir, 'left.html'),
        },
      },
    },
    test: {
      environment: 'jsdom',
      include: ['src/**/*.test.ts', 'config/**/*.test.ts'],
      restoreMocks: true,
      unstubEnvs: true,
      // `npm run test:coverage` (CI and the app's `check`) fails below these floors.
      coverage: {
        provider: 'v8',
        include: ['src/**/*.ts'],
        exclude: ['src/**/*.test.ts', 'src/env.d.ts'],
        reporter: ['text-summary'],
        thresholds: { lines: 98, statements: 98, functions: 97, branches: 92 },
      },
    },
  };
}

export default defineConfig(roomViteConfig);
