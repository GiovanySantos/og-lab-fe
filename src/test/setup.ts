import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';

import { connectSession } from '../lib/session';
import { resetMockAccess } from '../mocks/accessStore';
import { resetMockCourses } from '../mocks/coursesStore';
import { resetMockDiaries } from '../mocks/diariesHandlers';
import { resetMockHome } from '../mocks/homeHandlers';
import { resetMockDirectory } from '../mocks/mockDirectory';
import { resetMockProfiles } from '../mocks/profileHandlers';
import { resetMockSchedule } from '../mocks/scheduleStore';
import { resetMockSessions } from '../mocks/sessionHandlers';
import { disposeTestResources } from './disposables';
import { installDialogPolyfill } from './dialogPolyfill';
import { server } from './server';

// msw's 'error' strategy only logs and fails the request, so an unexpected call is recorded
// here and fails the test that made it.
const unhandledRequests: string[] = [];

installDialogPolyfill();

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
  resetMockDirectory();
  resetMockAccess();
  resetMockProfiles();
  resetMockHome();
  resetMockDiaries();
  resetMockCourses();
  resetMockSchedule();

  const unexpected = unhandledRequests.splice(0);
  if (unexpected.length > 0) {
    throw new Error(`Requests without a handler: ${unexpected.join(', ')}`);
  }
});

afterAll(() => {
  server.close();
});
