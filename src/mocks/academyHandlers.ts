import { type JsonBodyType, HttpResponse, delay, http } from 'msw';

import coursesDefault from '../../contracts/academy/v1/courses.default.json';
import coursesEmpty from '../../contracts/academy/v1/courses.empty.json';
import coursesError from '../../contracts/academy/v1/courses.error.json';
import liveClassesDefault from '../../contracts/academy/v1/live-classes.default.json';
import liveClassesEmpty from '../../contracts/academy/v1/live-classes.empty.json';
import liveClassesError from '../../contracts/academy/v1/live-classes.error.json';
import { academyPaths } from '../features/academia/api/academyQueries';
import { type AccessCheck, mockAccessCheck, refuseRequest } from './accessCheck';
import type { SessionScenario } from './sessionHandlers';

export type MockScenario = 'default' | 'empty' | 'error';

export interface AcademyScenarios {
  readonly courses: MockScenario;
  readonly liveClasses: MockScenario;
  /** `expired`: every request gets 401, so the first call after signing in ends the session. */
  readonly session?: SessionScenario;
}

interface ContractFixture {
  readonly status: number;
  readonly body: JsonBodyType;
}

const mockScenarios: readonly MockScenario[] = ['default', 'empty', 'error'];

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

/** Like the backend must: only a live access token gets through, and not while a password change is pending. */
function respondWith(fixture: ContractFixture, expired: boolean, check: AccessCheck) {
  return async ({ request }: { readonly request: Request }) => {
    await delay();
    const refused = await refuseRequest(request, expired, check);

    return refused ?? HttpResponse.json(fixture.body, { status: fixture.status });
  };
}

export type AcademyEndpoint = keyof typeof academyPaths;

const allAcademyEndpoints: readonly AcademyEndpoint[] = ['courses', 'liveClasses'];

/**
 * Serves the academy v1 contract fixtures, one scenario per endpoint, for the endpoints in
 * `served` (all by default). By default a token is live only when the session mock issued it;
 * with `npm run dev:be`, og-lab-be decides.
 */
export function academyHandlers(
  scenarios: AcademyScenarios,
  check: AccessCheck = mockAccessCheck,
  served: readonly AcademyEndpoint[] = allAcademyEndpoints,
) {
  const expired = scenarios.session === 'expired';
  const handlers = {
    courses: http.get(academyPaths.courses, respondWith(courseFixtures[scenarios.courses], expired, check)),
    liveClasses: http.get(
      academyPaths.liveClasses,
      respondWith(liveClassFixtures[scenarios.liveClasses], expired, check),
    ),
  };

  return served.map((endpoint) => handlers[endpoint]);
}

export function readMockScenario(value: string | null): MockScenario {
  return mockScenarios.find((scenario) => scenario === value) ?? 'default';
}
