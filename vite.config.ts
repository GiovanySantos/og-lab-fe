import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { msw } from 'msw/vite';
import { defineConfig } from 'vitest/config';

import { publicEnvGuard } from './config/publicEnv.ts';

export default defineConfig({
  plugins: [
    // Fails the build, the dev server and Vitest on a wrong VITE_ variable (spec criterion 18).
    publicEnvGuard(),
    react(),
    tailwindcss(),
    // Serves the mock Service Worker script in development only; builds never ship it.
    { ...msw({ mode: 'worker-only' }), apply: 'serve' },
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'config/**/*.test.ts'],
    restoreMocks: true,
  },
});
