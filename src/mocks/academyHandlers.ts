import { type JsonBodyType, HttpResponse, delay, http } from 'msw';

import liveClassesDefault from '../../contracts/academy/v1/live-classes.default.json';
import liveClassesEmpty from '../../contracts/academy/v1/live-classes.empty.json';
import liveClassesError from '../../contracts/academy/v1/live-classes.error.json';
import { academyPaths } from '../features/academia/api/academyQueries';
import { mockAccessCheck, refuseRequest } from './accessCheck';
import { type VideosScenario, coursesHandlers } from './coursesHandlers';
import type { SessionScenario } from './sessionHandlers';

export type MockScenario = 'default' | 'empty' | 'error';

export interface AcademyScenarios {
  readonly courses: MockScenario;
  readonly liveClasses: MockScenario;
  readonly videos?: VideosScenario;
  /** `expired`: every request gets 401, so the first call after signing in ends the session. */
  readonly session?: SessionScenario;
}

interface ContractFixture {
  readonly status: number;
  readonly body: JsonBodyType;
}

const mockScenarios: readonly MockScenario[] = ['default', 'empty', 'error'];

const liveClassFixtures: Readonly<Record<MockScenario, ContractFixture>> = {
  default: liveClassesDefault,
  empty: liveClassesEmpty,
  error: liveClassesError,
};

/**
 * Serves the academy v1 contract: the live classes' fixtures, one scenario each, and the
 * recorded courses with their management (`coursesHandlers`). A token is live only when the
 * session mock issued it, and not while a password change is pending, as the backend decides.
 */
export function academyHandlers({ courses, liveClasses, videos = 'default', session = 'default' }: AcademyScenarios) {
  const fixture = liveClassFixtures[liveClasses];

  return [
    http.get(academyPaths.liveClasses, async ({ request }) => {
      await delay();
      const refused = await refuseRequest(request, session === 'expired', mockAccessCheck);

      return refused ?? HttpResponse.json(fixture.body, { status: fixture.status });
    }),
    ...coursesHandlers({ courses, videos, session }),
  ];
}

export function readMockScenario(value: string | null): MockScenario {
  return mockScenarios.find((scenario) => scenario === value) ?? 'default';
}
