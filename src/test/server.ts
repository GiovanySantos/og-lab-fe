import { setupServer } from 'msw/node';

import { academyHandlers } from '../mocks/academyHandlers';
import { adminHandlers } from '../mocks/adminHandlers';
import { captchaHandlers } from '../mocks/captchaHandlers';
import { diariesHandlers } from '../mocks/diariesHandlers';
import { homeHandlers } from '../mocks/homeHandlers';
import { liveHandlers } from '../mocks/liveHandlers';
import { profileHandlers } from '../mocks/profileHandlers';
import { publicDiariesHandlers } from '../mocks/publicDiariesHandlers';
import { sessionHandlers } from '../mocks/sessionHandlers';

export const server = setupServer(
  ...sessionHandlers(),
  ...captchaHandlers(),
  ...adminHandlers({ admin: 'default' }),
  ...academyHandlers({ courses: 'default', liveClasses: 'default' }),
  ...liveHandlers({ liveJoin: 'default' }),
  ...profileHandlers({ profile: 'default' }),
  ...homeHandlers({ notices: 'default', rules: 'accepted' }),
  // Before the member routes, whose `/diaries/:id` would take `/diaries/public`.
  ...publicDiariesHandlers(),
  ...diariesHandlers({ diaries: 'default' }),
);
