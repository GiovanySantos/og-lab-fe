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

/** Like the backend must: only a live access token issued by the auth mock gets through. */
function respondWith(fixture: ContractFixture, session: SessionScenario) {
  return async ({ request }: { readonly request: Request }) => {
    await delay();
    const token = bearerToken(request);

    if (session === 'expired' || token === null || !isLiveMockAccessToken(token)) {
      return HttpResponse.json(unauthorized.body, { status: unauthorized.status });
    }
    return HttpResponse.json(fixture.body, { status: fixture.status });
  };
}

/** Serves the academy v1 contract fixtures, one scenario per endpoint. */
export function academyHandlers(scenarios: AcademyScenarios) {
  const session = scenarios.session ?? 'default';

  return [
    http.get(academyPaths.courses, respondWith(courseFixtures[scenarios.courses], session)),
    http.get(
      academyPaths.liveClasses,
      respondWith(liveClassFixtures[scenarios.liveClasses], session),
    ),
  ];
}

export function readMockScenario(value: string | null): MockScenario {
  return mockScenarios.find((scenario) => scenario === value) ?? 'default';
}

export function readSessionScenario(value: string | null): SessionScenario {
  return sessionScenarios.find((scenario) => scenario === value) ?? 'default';
}
