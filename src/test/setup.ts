import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';

import { noticeStorageKey } from '../features/academia/aoVivo/liveNotices';
import { connectSession } from '../lib/session';
import { resetMockAcademyAdmin } from '../mocks/academyAdminHandlers';
import { resetMockAccess } from '../mocks/accessStore';
import { resetMockLiveSummary } from '../mocks/academyHandlers';
import { resetMockAcademyLive } from '../mocks/academyLiveHandlers';
import { resetMockDiaries } from '../mocks/diariesHandlers';
import { resetMockCommunity } from '../mocks/communityHandlers';
import { resetMockDiscussions } from '../mocks/discussionsHandlers';
import { resetMockHome } from '../mocks/homeHandlers';
import { resetMockMedia } from '../mocks/mediaHandlers';
import { resetMockDirectory } from '../mocks/mockDirectory';
import { resetMockPartners } from '../mocks/partnersHandlers';
import { resetMockProfiles } from '../mocks/profileHandlers';
import { resetMockSecondFactor } from '../mocks/secondFactorStore';
import { resetMockSessions } from '../mocks/sessionHandlers';
import { resetMockVoice } from '../mocks/voiceHandlers';
import { resetMockLiveRoom } from '../mocks/academyLiveRoomHandlers';
import { resetMockLibrary } from '../mocks/libraryHandlers';
import { disposeTestResources } from './disposables';
import { installDialogPolyfill, installPopoverPolyfill } from './dialogPolyfill';
import { server } from './server';

// msw's 'error' strategy only logs and fails the request, so an unexpected call is recorded
// here and fails the test that made it.
const unhandledRequests: string[] = [];

installDialogPolyfill();

// The error toast repeats, for the eye only (`aria-hidden`), what the form already says: text
// queries find the form's own message, and a test reads the toast through `errorToastText`.
//
// `findBy*` and `waitFor` wait up to 3 s, not Testing Library's 1 s. The first test of a file
// renders on a cold worker (React and the app's code not yet compiled by the JIT) and a page such
// as Diários makes four requests in a row before it shows: about 0.3 s alone, and past 1 s when
// `npm run check` runs every file with coverage on a busy machine, where the first test of
// Diários or Gestão then failed now and then. A test that should pass passes as soon as the
// screen is right; only a failing one waits longer.
configure({ defaultIgnore: 'script, style, [data-error-toast], [data-error-toast] *', asyncUtilTimeout: 3000 });
installPopoverPolyfill();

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
  resetMockSecondFactor();
  resetMockAccess();
  resetMockAcademyAdmin();
  resetMockAcademyLive();
  resetMockLiveSummary();
  // The live-class notice's memory, which the academia shell keeps between reads.
  localStorage.removeItem(noticeStorageKey);
  resetMockProfiles();
  resetMockMedia();
  resetMockHome();
  resetMockDiaries();
  resetMockDiscussions();
  resetMockCommunity();
  resetMockLibrary();
  resetMockVoice();
  resetMockLiveRoom();
  resetMockPartners();

  const unexpected = unhandledRequests.splice(0);
  if (unexpected.length > 0) {
    throw new Error(`Requests without a handler: ${unexpected.join(', ')}`);
  }
});

afterAll(() => {
  server.close();
});
