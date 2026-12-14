import { academyHandlers, readMockScenario } from './academyHandlers';
import { accessHandlers, readAccessScenario } from './accessHandlers';
import { adminHandlers, readAdminScenario } from './adminHandlers';
import { dataHandlers, readDataScenario } from './dataHandlers';
import { readVideosScenario } from './coursesHandlers';
import { captchaHandlers, readCaptchaScenario } from './captchaHandlers';
import {
  diariesHandlers,
  readDiariesScenario,
  readDiaryWriteScenario,
  readMessagesScenario,
  readReportsScenario,
} from './diariesHandlers';
import { discussionsHandlers, readDiscussionWriteScenario, readDiscussionsScenario } from './discussionsHandlers';
import { publicDiariesHandlers, readPublicDiariesScenario } from './publicDiariesHandlers';
import { homeHandlers, readNoticesScenario, readRulesScenario } from './homeHandlers';
import { liveHandlers, readLiveJoinScenario } from './liveHandlers';
import { profileHandlers, readProfileScenario } from './profileHandlers';
import { readScheduleScenario, scheduleHandlers } from './scheduleHandlers';
import {
  readEmailLinkScenario,
  readLoginScenario,
  readRecoveryScenario,
  readSessionScenario,
  sessionHandlers,
} from './sessionHandlers';

/** `mock`: `npm run dev`, everything mocked. `be`: `npm run dev:be`, og-lab-be answers. */
export type DevApiMode = 'mock' | 'be';

/**
 * The development server's handlers. With `mock`, the session, staff, access, academy, live, profile, home, diaries and discussions mocks
 * from the contracts. With `be`, og-lab-be answers every API route through the dev proxy, and the
 * scenario parameters have no effect. The Turnstile site key, which the hosting Worker serves in production, is mocked in
 * both modes with Cloudflare's test keys (`captcha`); against og-lab-be, its own test secret key
 * must pair with it.
 */
export function devHandlers(params: URLSearchParams, mode: DevApiMode) {
  const session = readSessionScenario(params.get('session'));
  const academy = {
    courses: readMockScenario(params.get('courses')),
    liveClasses: readMockScenario(params.get('liveClasses')),
    videos: readVideosScenario(params.get('videos')),
  };

  const captcha = captchaHandlers(readCaptchaScenario(params.get('captcha')));

  if (mode === 'be') {
    return captcha;
  }
  return [
    ...captcha,
    ...sessionHandlers(readLoginScenario(params.get('login')), {
      recovery: readRecoveryScenario(params.get('recovery')),
      emailLink: readEmailLinkScenario(params.get('emailLink')),
    }),
    // Before the staff routes, so `/admin/data` is never taken for another `/admin` route.
    ...dataHandlers({ data: readDataScenario(params.get('data')), session }),
    ...adminHandlers({ admin: readAdminScenario(params.get('admin')), session }),
    ...accessHandlers({ access: readAccessScenario(params.get('access')), session }),
    ...academyHandlers({ ...academy, session }),
    ...scheduleHandlers({ schedule: readScheduleScenario(params.get('schedule')), session }),
    ...liveHandlers({ liveJoin: readLiveJoinScenario(params.get('liveJoin')), session }),
    ...profileHandlers({ profile: readProfileScenario(params.get('profile')), session }),
    ...homeHandlers({
      notices: readNoticesScenario(params.get('notices')),
      rules: readRulesScenario(params.get('rules')),
      session,
    }),
    // Before the member routes, whose `/diaries/:id` would take `/diaries/public`.
    ...publicDiariesHandlers(readPublicDiariesScenario(params.get('public'))),
    ...diariesHandlers({
      diaries: readDiariesScenario(params.get('diaries')),
      messages: readMessagesScenario(params.get('messages')),
      writes: readDiaryWriteScenario(params.get('diaryWrites')),
      reports: readReportsScenario(params.get('reports')),
      session,
    }),
    ...discussionsHandlers({
      discussions: readDiscussionsScenario(params.get('discussions')),
      writes: readDiscussionWriteScenario(params.get('discussionWrites')),
      session,
    }),
  ];
}
