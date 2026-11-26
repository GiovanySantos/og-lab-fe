import { setupServer } from 'msw/node';

import { academyHandlers } from '../mocks/academyHandlers';

export const server = setupServer(...academyHandlers({ courses: 'default', liveClasses: 'default' }));
