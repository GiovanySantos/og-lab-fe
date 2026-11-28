import { type JsonBodyType, HttpResponse, delay, http } from 'msw';

import coursesDefault from '../../contracts/academy/v1/courses.default.json';
import coursesEmpty from '../../contracts/academy/v1/courses.empty.json';
import coursesError from '../../contracts/academy/v1/courses.error.json';
import liveClassesDefault from '../../contracts/academy/v1/live-classes.default.json';
import liveClassesEmpty from '../../contracts/academy/v1/live-classes.empty.json';
import liveClassesError from '../../contracts/academy/v1/live-classes.error.json';
import unauthorized from '../../contracts/auth/v1/unauthorized.json';
import { academyPaths } from '../features/academia/api/academyQueries';
import { bearerToken } from './authHandlers';
import { isLiveMockAccessToken } from './mockSessions';

export type MockScenario = 'default' | 'empty' | 'error';

/** `expired`: every request gets 401, so the first call after signing in ends the session. */
export type SessionScenario = 'default' | 'expired';

export interface AcademyScenarios {
  readonly courses: MockScenario;
  readonly liveClasses: MockScenario;
  readonly session?: SessionScenario;
}

interface ContractFixture {
  readonly status: number;
  readonly body: JsonBodyType;
}

const mockScenarios: readonly MockScenario[] = ['default', 'empty', 'error'];
const sessionScenarios: readonly SessionScenario[] = ['default', 'expired'];

const courseFixtures: Readonly<Record<MockScenario, ContractFixture>> = {
  default: coursesDefault,
  empty: coursesEmpty,
  error: coursesError,
};

const liveClassFixtures: Readonly<Record<MockScenario, ContractFixture>> = {
  default: liveClassesDefault,
  empty: liveClassesEmpty,
  error: liveClassesError,
};

/** Whether an access token is still live where it was issued. */
export type LiveTokenCheck = (token: string) => boolean | Promise<boolean>;

/** Like the backend must: only a live access token gets through, checked in this order. */
function respondWith(fixture: ContractFixture, session: SessionScenario, isLiveToken: LiveTokenCheck) {
  return async ({ request }: { readonly request: Request }) => {
    await delay();
    const token = bearerToken(request);

    if (session === 'expired' || token === null || !(await isLiveToken(token))) {
      return HttpResponse.json(unauthorized.body, { status: unauthorized.status });
    }
    return HttpResponse.json(fixture.body, { status: fixture.status });
  };
}

export type AcademyEndpoint = keyof typeof academyPaths;

const allAcademyEndpoints: readonly AcademyEndpoint[] = ['courses', 'liveClasses'];

/**
 * Serves the academy v1 contract fixtures, one scenario per endpoint, for the endpoints in
 * `served` (all by default). By default a token is live only when the auth mock issued it;
 * against the local Supabase, its GoTrue decides.
 */
export function academyHandlers(
  scenarios: AcademyScenarios,
  isLiveToken: LiveTokenCheck = isLiveMockAccessToken,
  served: readonly AcademyEndpoint[] = allAcademyEndpoints,
) {
  const session = scenarios.session ?? 'default';
  const handlers = {
    courses: http.get(
      academyPaths.courses,
      respondWith(courseFixtures[scenarios.courses], session, isLiveToken),
    ),
    liveClasses: http.get(
      academyPaths.liveClasses,
      respondWith(liveClassFixtures[scenarios.liveClasses], session, isLiveToken),
    ),
  };

  return served.map((endpoint) => handlers[endpoint]);
}

export function readMockScenario(value: string | null): MockScenario {
  return mockScenarios.find((scenario) => scenario === value) ?? 'default';
}

export function readSessionScenario(value: string | null): SessionScenario {
  return sessionScenarios.find((scenario) => scenario === value) ?? 'default';
}
