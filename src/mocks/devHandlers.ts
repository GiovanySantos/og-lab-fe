import type { DevAuthSource } from '../features/auth/authConfig';
import { academyHandlers, readMockScenario, readSessionScenario } from './academyHandlers';
import { authHandlers, readLoginScenario } from './authHandlers';
import { goTrueUserCheck } from './goTrueUserCheck';
import { liveHandlers, readLiveJoinScenario } from './liveHandlers';

/**
 * The development server's handlers. With the auth mock, the auth, academy and live mocks.
 * With the local Supabase, the courses mock only: no auth handler answers, so auth-js reaches
 * the local GoTrue, which also decides which tokens are live, and the live class list and
 * join pass through to og-lab-be, which serves them (spec A9, A12). `login=`, `liveClasses=`
 * and `liveJoin=` then have no effect.
 */
export function devHandlers(params: URLSearchParams, source: DevAuthSource) {
  const session = readSessionScenario(params.get('session'));
  const academy = {
    courses: readMockScenario(params.get('courses')),
    liveClasses: readMockScenario(params.get('liveClasses')),
    session,
  };

  if (source.kind === 'local') {
    return academyHandlers(academy, goTrueUserCheck(source.config), ['courses']);
  }
  return [
    ...authHandlers(source.config, { login: readLoginScenario(params.get('login')) }),
    ...academyHandlers(academy),
    ...liveHandlers({ liveJoin: readLiveJoinScenario(params.get('liveJoin')), session }),
  ];
}
