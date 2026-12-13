import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import type { Plugin } from 'vite';

const scriptPath = '/mockServiceWorker.js';

/**
 * Runs before MSW's own script and keeps a lesson's video away from it. The worker sends again
 * every request it does not mock, and a browser drops the `Range` header of a request a page
 * sends again for a `<video>`: og-lab-be would answer the file's first bytes every time, until
 * the player gave up. A `fetch` event nobody answers goes on as the browser made it.
 */
export const videoBypassScript = `addEventListener('fetch', (event) => {
  if (/^\\/academy\\/lessons\\/[^/]+\\/video$/.test(new URL(event.request.url).pathname)) {
    event.stopImmediatePropagation();
  }
});
`;

/**
 * Serves the mock Service Worker in development only; builds never ship it. The headers are those
 * of `msw/vite`, which serves the same script but leaves no room for another line.
 */
export function mockWorkerPlugin(): Plugin {
  return {
    name: 'oglab-mock-worker',
    apply: 'serve',
    configureServer(server) {
      const script = videoBypassScript + readFileSync(createRequire(import.meta.url).resolve('msw/mockServiceWorker.js'), 'utf8');

      server.middlewares.use(scriptPath, (_request, response) => {
        response.writeHead(200, {
          'Cache-Control': 'no-cache',
          'Content-Type': 'application/javascript; charset=utf-8',
          'Service-Worker-Allowed': '/',
        });
        response.end(script);
      });
    },
  };
}
