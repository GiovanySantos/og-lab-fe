import { setupServer } from 'msw/node';

import { mockAuthConfig } from '../features/auth/authConfig';
import { academyHandlers } from '../mocks/academyHandlers';
import { authHandlers } from '../mocks/authHandlers';

export const server = setupServer(
  ...authHandlers(mockAuthConfig, { login: 'default' }),
  ...academyHandlers({ courses: 'default', liveClasses: 'default' }),
);
