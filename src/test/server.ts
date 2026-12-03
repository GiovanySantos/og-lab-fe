import { setupServer } from 'msw/node';

import { academyHandlers } from '../mocks/academyHandlers';
import { adminHandlers } from '../mocks/adminHandlers';
import { liveHandlers } from '../mocks/liveHandlers';
import { sessionHandlers } from '../mocks/sessionHandlers';

export const server = setupServer(
  ...sessionHandlers(),
  ...adminHandlers({ admin: 'default' }),
  ...academyHandlers({ courses: 'default', liveClasses: 'default' }),
  ...liveHandlers({ liveJoin: 'default' }),
);
