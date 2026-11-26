import { setupWorker } from 'msw/browser';

import { academyHandlers, readMockScenario } from './academyHandlers';

/**
 * Development only, until a server exists. The scenario of each endpoint comes
 * from the address, for example `/academia?courses=empty&liveClasses=error`.
 */
export async function startMockWorker(search: string): Promise<void> {
  const params = new URLSearchParams(search);
  const worker = setupWorker(
    ...academyHandlers({
      courses: readMockScenario(params.get('courses')),
      liveClasses: readMockScenario(params.get('liveClasses')),
    }),
  );

  await worker.start({ onUnhandledFrame: 'bypass' });
}
