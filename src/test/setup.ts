import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';

import { connectSession } from '../lib/session';
import { resetMockSessions } from '../mocks/mockSessions';
import { disposeTestResources } from './disposables';
import { server } from './server';

// msw's 'error' strategy only logs and fails the request, so an unexpected call (such as
// GET /auth/v1/user) is recorded here and fails the test that made it.
const unhandledRequests: string[] = [];

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
  server.events.on('request:unhandled', ({ request }) => {
    unhandledRequests.push(`${request.method} ${request.url}`);
  });
});

afterEach(async () => {
  cleanup();
  server.resetHandlers();
  connectSession(null);
  await disposeTestResources();
  resetMockSessions();

  const unexpected = unhandledRequests.splice(0);
  if (unexpected.length > 0) {
    throw new Error(`Requests without a handler: ${unexpected.join(', ')}`);
  }
});

afterAll(() => {
  server.close();
});
