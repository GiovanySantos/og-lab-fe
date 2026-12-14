import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';

import { connectSession } from '../lib/session';
import { resetMockAccess } from '../mocks/accessStore';
import { resetMockCourses } from '../mocks/coursesStore';
import { resetMockDiaries } from '../mocks/diariesHandlers';
import { resetMockDiscussions } from '../mocks/discussionsHandlers';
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

// The library gives up after 1 s, less than a page's first render takes while the whole suite
// keeps every core busy. A screen that never comes still fails, inside Vitest's 5 s per test.
configure({ asyncUtilTimeout: 4_000 });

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
  resetMockDiscussions();

  const unexpected = unhandledRequests.splice(0);
  if (unexpected.length > 0) {
    throw new Error(`Requests without a handler: ${unexpected.join(', ')}`);
  }
});

afterAll(() => {
  server.close();
});
