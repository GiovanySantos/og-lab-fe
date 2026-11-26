import { type JsonBodyType, HttpResponse, delay, http } from 'msw';

import coursesDefault from '../../contracts/academy/v1/courses.default.json';
import coursesEmpty from '../../contracts/academy/v1/courses.empty.json';
import coursesError from '../../contracts/academy/v1/courses.error.json';
import liveClassesDefault from '../../contracts/academy/v1/live-classes.default.json';
import liveClassesEmpty from '../../contracts/academy/v1/live-classes.empty.json';
import liveClassesError from '../../contracts/academy/v1/live-classes.error.json';
import { academyPaths } from '../features/academia/api/academyQueries';

export type MockScenario = 'default' | 'empty' | 'error';

export interface AcademyScenarios {
  readonly courses: MockScenario;
  readonly liveClasses: MockScenario;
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

function respondWith(fixture: ContractFixture) {
  return async () => {
    await delay();
    return HttpResponse.json(fixture.body, { status: fixture.status });
  };
}

/** Serves the academy v1 contract fixtures, one scenario per endpoint. */
export function academyHandlers(scenarios: AcademyScenarios) {
  return [
    http.get(academyPaths.courses, respondWith(courseFixtures[scenarios.courses])),
    http.get(academyPaths.liveClasses, respondWith(liveClassFixtures[scenarios.liveClasses])),
  ];
}

export function readMockScenario(value: string | null): MockScenario {
  return mockScenarios.find((scenario) => scenario === value) ?? 'default';
}
