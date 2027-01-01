import { academyAdminHandlers, readAcademyAdminScenario } from './academyAdminHandlers';
import { academyHandlers, readLiveScenario, readMockScenario } from './academyHandlers';
import { academyLearningHandlers, readLearningScenario } from './academyLearningHandlers';
import { academyTeachingHandlers, readTeachingScenario, readTeachingUploadScenario } from './academyTeachingHandlers';
import { academyLiveHandlers, readAcademyLiveScenario } from './academyLiveHandlers';
import { academyLiveRoomHandlers, readLiveRoomScenario } from './academyLiveRoomHandlers';
import { accessHandlers, readAccessScenario } from './accessHandlers';
import { adminHandlers, readAdminScenario } from './adminHandlers';
import { beAccessCheck } from './beAccessCheck';
import { dataHandlers, readDataScenario } from './dataHandlers';
import { betaConfigHandlers, betaReportHandlers, readBetaConfigScenario, readBetaReportsScenario } from './betaHandlers';
import { betaTriageHandlers, readBetaTriageScenario } from './betaTriageHandlers';
import { captchaHandlers, readCaptchaScenario } from './captchaHandlers';
import { legalConfigHandlers, readLegalConfigScenario } from './legalConfigHandlers';
import {
  diariesHandlers,
  readDiariesScenario,
  readDiaryWriteScenario,
  readMessagesScenario,
  readReportsScenario,
} from './diariesHandlers';
import { communityHandlers, readCommunityScenario, readCommunityWriteScenario } from './communityHandlers';
import { discussionsHandlers, readDiscussionWriteScenario, readDiscussionsScenario } from './discussionsHandlers';
import { partnersHandlers, readPartnerWriteScenario, readPartnersScenario } from './partnersHandlers';
import { publicDiariesHandlers, readPublicDiariesScenario } from './publicDiariesHandlers';
import { roomHandlers } from './roomHandlers';
import { readVoiceScenario, voiceHandlers } from './voiceHandlers';
import { libraryHandlers, readLibraryScenario } from './libraryHandlers';
import { homeHandlers, readNoticesScenario, readRulesScenario } from './homeHandlers';
import { liveHandlers, readLiveJoinScenario } from './liveHandlers';
import { mediaHandlers } from './mediaHandlers';
import { profileHandlers, readProfileScenario } from './profileHandlers';
import { secondFactorHandlers } from './secondFactorHandlers';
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
 * The development server's handlers. With `mock`, the session, staff, access, academy, live, profile, media, home, diaries, discussions, community, partners, creators' rooms, voice and library mocks
 * from the contracts. With `be`, the courses, tracks and live summary mocks only (og-lab-be serves none of them yet),
 * which asks the backend whether the Bearer may read the academy; `/session`, `/admin` and the
 * rest of `/academy` pass through to the backend by the dev proxy. The `session`, `login`,
 * `recovery`, `emailLink`, `admin`, `academyAdmin`, `secondFactor`, `data`, `access`, `liveClasses`, `tracks`, `live`, `academyLive`, `learning`, `teaching`, `teachingUpload`, `liveJoin`, `profile`, `media`, `notices`, `rules`, `diaries`, `messages`, `pinned`, `diaryWrites`, `reports`, `public`, `discussions`, `discussionWrites`, `community`, `communityWrites`, `partners`, `partnerWrites`, `voice`, `liveRoom`, `betaReports`, `betaTriage` and `library` parameters then have
 * no effect. The Turnstile site key, which the hosting Worker serves in production, is mocked in
 * both modes with Cloudflare's test keys (`captcha`), and so are the operator (`legal`) and the
 * closed beta's switch (`beta`); against og-lab-be, its own test secret key
 * must pair with it.
 */
export function devHandlers(params: URLSearchParams, mode: DevApiMode) {
  const session = readSessionScenario(params.get('session'));
  const academy = {
    courses: readMockScenario(params.get('courses')),
    liveClasses: readMockScenario(params.get('liveClasses')),
    tracks: readMockScenario(params.get('tracks')),
    live: readLiveScenario(params.get('live')),
  };

  const captcha = [
    ...captchaHandlers(readCaptchaScenario(params.get('captcha'))),
    ...legalConfigHandlers(readLegalConfigScenario(params.get('legal'))),
    ...betaConfigHandlers(readBetaConfigScenario(params.get('beta'))),
  ];

  if (mode === 'be') {
    // No mock session scenario here: `session=expired` would answer 401 before og-lab-be is asked.
    return [...captcha, ...academyHandlers(academy, beAccessCheck(), ['courses', 'tracks', 'live'])];
  }
  return [
    ...captcha,
    ...betaReportHandlers(readBetaReportsScenario(params.get('betaReports'))),
    ...sessionHandlers(readLoginScenario(params.get('login')), {
      recovery: readRecoveryScenario(params.get('recovery')),
      emailLink: readEmailLinkScenario(params.get('emailLink')),
    }),
    // The second factor's own `/admin` routes (its scenario is read in `browser.ts`).
    ...secondFactorHandlers(),
    // Before the staff routes, so `/admin/data` is never taken for another `/admin` route.
    ...dataHandlers({ data: readDataScenario(params.get('data')), session }),
    ...betaTriageHandlers(readBetaTriageScenario(params.get('betaTriage'))),
    ...academyAdminHandlers({ academyAdmin: readAcademyAdminScenario(params.get('academyAdmin')), session }),
    ...adminHandlers({ admin: readAdminScenario(params.get('admin')), session }),
    ...accessHandlers({ access: readAccessScenario(params.get('access')), session }),
    ...academyHandlers({ ...academy, session }),
    ...academyLearningHandlers({ learning: readLearningScenario(params.get('learning')), session }),
    ...academyTeachingHandlers({
      teaching: readTeachingScenario(params.get('teaching')),
      upload: readTeachingUploadScenario(params.get('teachingUpload')),
      session,
    }),
    ...academyLiveHandlers({ academyLive: readAcademyLiveScenario(params.get('academyLive')), session }),
    ...liveHandlers({ liveJoin: readLiveJoinScenario(params.get('liveJoin')), session }),
    ...profileHandlers({ profile: readProfileScenario(params.get('profile')), session }),
    ...mediaHandlers({ session }),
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
    ...communityHandlers({
      community: readCommunityScenario(params.get('community')),
      writes: readCommunityWriteScenario(params.get('communityWrites')),
      session,
    }),
    ...partnersHandlers({
      partners: readPartnersScenario(params.get('partners')),
      writes: readPartnerWriteScenario(params.get('partnerWrites')),
      session,
    }),
    ...voiceHandlers({ voice: readVoiceScenario(params.get('voice')), session }),
    ...academyLiveRoomHandlers({ liveRoom: readLiveRoomScenario(params.get('liveRoom')), session }),
    ...libraryHandlers({ library: readLibraryScenario(params.get('library')), session }),
    // The creators' rooms share Parceiros' scenarios (`contracts/creator-rooms/v1/`).
    ...roomHandlers({
      partners: readPartnersScenario(params.get('partners')),
      writes: readPartnerWriteScenario(params.get('partnerWrites')),
      session,
    }),
  ];
}
