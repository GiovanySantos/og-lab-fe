import { setupServer } from 'msw/node';

import { academyHandlers } from '../mocks/academyHandlers';
import { academyLiveHandlers } from '../mocks/academyLiveHandlers';
import { academyLiveRoomHandlers } from '../mocks/academyLiveRoomHandlers';
import { accessHandlers } from '../mocks/accessHandlers';
import { adminHandlers } from '../mocks/adminHandlers';
import { betaConfigHandlers, betaReportHandlers } from '../mocks/betaHandlers';
import { betaTriageHandlers } from '../mocks/betaTriageHandlers';
import { captchaHandlers } from '../mocks/captchaHandlers';
import { legalConfigHandlers } from '../mocks/legalConfigHandlers';
import { communityHandlers } from '../mocks/communityHandlers';
import { dataHandlers } from '../mocks/dataHandlers';
import { diariesHandlers } from '../mocks/diariesHandlers';
import { discussionsHandlers } from '../mocks/discussionsHandlers';
import { homeHandlers } from '../mocks/homeHandlers';
import { liveHandlers } from '../mocks/liveHandlers';
import { mediaHandlers } from '../mocks/mediaHandlers';
import { partnersHandlers } from '../mocks/partnersHandlers';
import { profileHandlers } from '../mocks/profileHandlers';
import { publicDiariesHandlers } from '../mocks/publicDiariesHandlers';
import { roomHandlers } from '../mocks/roomHandlers';
import { secondFactorHandlers } from '../mocks/secondFactorHandlers';
import { sessionHandlers } from '../mocks/sessionHandlers';
import { voiceHandlers } from '../mocks/voiceHandlers';
import { libraryHandlers } from '../mocks/libraryHandlers';

export const server = setupServer(
  ...sessionHandlers(),
  ...captchaHandlers(),
  ...legalConfigHandlers(),
  ...betaConfigHandlers(),
  ...betaReportHandlers(),
  ...dataHandlers({ data: 'default' }),
  // Before the staff routes, as in development.
  ...secondFactorHandlers(),
  ...betaTriageHandlers(),
  ...adminHandlers({ admin: 'default' }),
  ...accessHandlers({ access: 'default' }),
  ...academyHandlers({ courses: 'default', liveClasses: 'default' }),
  ...academyLiveHandlers({ academyLive: 'default' }),
  ...liveHandlers({ liveJoin: 'default' }),
  ...profileHandlers({ profile: 'default' }),
  ...homeHandlers({ notices: 'default', rules: 'accepted' }),
  // Before the member routes, whose `/diaries/:id` would take `/diaries/public`.
  ...publicDiariesHandlers(),
  ...diariesHandlers({ diaries: 'default' }),
  ...discussionsHandlers({ discussions: 'default' }),
  ...communityHandlers({ community: 'default' }),
  ...partnersHandlers({ partners: 'default' }),
  ...roomHandlers({ partners: 'default' }),
  ...mediaHandlers(),
  ...voiceHandlers({ voice: 'default' }),
  ...academyLiveRoomHandlers({ liveRoom: 'default' }),
  ...libraryHandlers({ library: 'default' }),
);
