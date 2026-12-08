import { academyHandlers, readMockScenario } from './academyHandlers';
import { accessHandlers, readAccessScenario } from './accessHandlers';
import { adminHandlers, readAdminScenario } from './adminHandlers';
import { beAccessCheck } from './beAccessCheck';
import { liveHandlers, readLiveJoinScenario } from './liveHandlers';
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
 * The development server's handlers. With `mock`, the session, staff, access, academy and live mocks
 * from the contracts. With `be`, the courses mock only (og-lab-be has no courses route yet),
 * which asks the backend whether the Bearer may read the academy; `/session`, `/admin` and the
 * rest of `/academy` pass through to the backend by the dev proxy. The `session`, `login`,
 * `recovery`, `emailLink`, `admin`, `access`, `liveClasses` and `liveJoin` parameters then have
 * no effect.
 */
export function devHandlers(params: URLSearchParams, mode: DevApiMode) {
  const session = readSessionScenario(params.get('session'));
  const academy = {
    courses: readMockScenario(params.get('courses')),
    liveClasses: readMockScenario(params.get('liveClasses')),
  };

  if (mode === 'be') {
    // No mock session scenario here: `session=expired` would answer 401 before og-lab-be is asked.
    return academyHandlers(academy, beAccessCheck(), ['courses']);
  }
  return [
    ...sessionHandlers(readLoginScenario(params.get('login')), {
      recovery: readRecoveryScenario(params.get('recovery')),
      emailLink: readEmailLinkScenario(params.get('emailLink')),
    }),
    ...adminHandlers({ admin: readAdminScenario(params.get('admin')), session }),
    ...accessHandlers({ access: readAccessScenario(params.get('access')), session }),
    ...academyHandlers({ ...academy, session }),
    ...liveHandlers({ liveJoin: readLiveJoinScenario(params.get('liveJoin')), session }),
  ];
}
