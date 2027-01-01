import { type JsonBodyType, HttpResponse, delay, http } from 'msw';

import coursesDefault from '../../contracts/academy/v1/courses.default.json';
import coursesEmpty from '../../contracts/academy/v1/courses.empty.json';
import coursesError from '../../contracts/academy/v1/courses.error.json';
import liveClassesDefault from '../../contracts/academy/v1/live-classes.default.json';
import liveClassesEmpty from '../../contracts/academy/v1/live-classes.empty.json';
import liveClassesError from '../../contracts/academy/v1/live-classes.error.json';
import tracksDefault from '../../contracts/academy/v1/tracks.default.json';
import tracksEmpty from '../../contracts/academy/v1/tracks.empty.json';
import liveEmpty from '../../contracts/academy-live/v1/live.empty.json';
import liveNext from '../../contracts/academy-live/v1/live.next.json';
import liveNow from '../../contracts/academy-live/v1/live.now.json';
import { academyPaths } from '../features/academia/api/academyQueries';
import { academyLivePaths } from '../features/academia/aoVivo/api/liveApi';
import { type AccessCheck, mockAccessCheck, refuseRequest } from './accessCheck';
import type { SessionScenario } from './sessionHandlers';

export type MockScenario = 'default' | 'empty' | 'error';

/** The entrance's live side: a room open now (1a), the next class (1b), nothing (1c), or 503. */
export type LiveScenario = 'now' | 'next' | 'empty' | 'error';

export interface AcademyScenarios {
  readonly courses: MockScenario;
  readonly liveClasses: MockScenario;
  /** The entrance's recorded side (`GET /academy/tracks`); `default` when left out. */
  readonly tracks?: MockScenario;
  /** The entrance's live side (`GET /academy/live`); `now` when left out. */
  readonly live?: LiveScenario;
  /** `expired`: every request gets 401, so the first call after signing in ends the session. */
  readonly session?: SessionScenario;
}

interface ContractFixture {
  readonly status: number;
  readonly body: JsonBodyType;
}

const mockScenarios: readonly MockScenario[] = ['default', 'empty', 'error'];
const liveScenarios: readonly LiveScenario[] = ['now', 'next', 'empty', 'error'];

/** What og-lab-be answers when a summary cannot be read. */
const unavailable: ContractFixture = { status: 503, body: { error: 'The academy is unavailable.' } };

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

const tracksFixtures: Readonly<Record<MockScenario, ContractFixture>> = {
  default: tracksDefault,
  empty: tracksEmpty,
  error: unavailable,
};

type LiveFixture = typeof liveNow | typeof liveNext | typeof liveEmpty;

const liveFixtures: Readonly<Record<Exclude<LiveScenario, 'error'>, LiveFixture>> = {
  now: liveNow,
  next: liveNext,
  empty: liveEmpty,
};

type RouteParams = Readonly<Record<string, string | readonly string[] | undefined>>;

/** Like the backend must: only a live access token gets through, and not while a password change is pending. */
function respondWith(fixture: ContractFixture, expired: boolean, check: AccessCheck) {
  return async ({ request }: { readonly request: Request }) => {
    await delay();
    const refused = await refuseRequest(request, expired, check);

    return refused ?? HttpResponse.json(fixture.body, { status: fixture.status });
  };
}

/** The reminders and «Me avise da próxima» chosen since the last reset, over the fixture's. */
const reminders = new Map<string, boolean>();
let notifyNext: boolean | undefined;

/** Forgets the reminders and «Me avise da próxima» chosen, so each test starts from the fixture. */
export function resetMockLiveSummary(): void {
  reminders.clear();
  notifyNext = undefined;
}

/**
 * `GET /academy/live` and the entrance's two writes, with the reminders kept in this mock's
 * memory, so «Lembrar» and «Me avise da próxima» stay on after the summary is read again.
 */
function liveHandlers(scenario: LiveScenario, expired: boolean, check: AccessCheck) {
  const write =
    (apply: (params: RouteParams) => void) =>
    async ({ request, params }: { readonly request: Request; readonly params: RouteParams }) => {
      await delay();
      const refused = await refuseRequest(request, expired, check);

      if (refused !== null) {
        return refused;
      }
      apply(params);
      return new HttpResponse(null, { status: 204 });
    };
  const classIdOf = (params: RouteParams) => String(params['classId']);
  // MSW's own pattern: the builder would encode the colon of the parameter.
  const reminderPath = '/academy/live/:classId/reminder';
  const read =
    scenario === 'error'
      ? respondWith(unavailable, expired, check)
      : async ({ request }: { readonly request: Request }) => {
          await delay();
          const refused = await refuseRequest(request, expired, check);
          const { body } = liveFixtures[scenario];

          return (
            refused ??
            HttpResponse.json({
              ...body,
              upcoming: body.upcoming.map((item) => ({ ...item, reminded: reminders.get(item.id) ?? item.reminded })),
              notifyNext: notifyNext ?? body.notifyNext,
            })
          );
        };

  return [
    http.get(academyPaths.live, read),
    http.put(reminderPath, write((params) => reminders.set(classIdOf(params), true))),
    http.delete(reminderPath, write((params) => reminders.set(classIdOf(params), false))),
    http.put(
      academyLivePaths.notifyNext,
      write(() => {
        notifyNext = true;
      }),
    ),
    http.delete(
      academyLivePaths.notifyNext,
      write(() => {
        notifyNext = false;
      }),
    ),
  ];
}

export type AcademyEndpoint = keyof typeof academyPaths;

const allAcademyEndpoints: readonly AcademyEndpoint[] = ['courses', 'liveClasses', 'tracks', 'live'];

/**
 * Serves the academy contract fixtures (academy v1, and academy live v1's summary with the
 * entrance's writes), one scenario per endpoint, for the endpoints in `served` (all by
 * default). By default a token is live only when the session mock issued it; with
 * `npm run dev:be`, og-lab-be decides.
 */
export function academyHandlers(
  scenarios: AcademyScenarios,
  check: AccessCheck = mockAccessCheck,
  served: readonly AcademyEndpoint[] = allAcademyEndpoints,
) {
  const expired = scenarios.session === 'expired';
  const handlers = {
    courses: [http.get(academyPaths.courses, respondWith(courseFixtures[scenarios.courses], expired, check))],
    liveClasses: [
      http.get(academyPaths.liveClasses, respondWith(liveClassFixtures[scenarios.liveClasses], expired, check)),
    ],
    tracks: [http.get(academyPaths.tracks, respondWith(tracksFixtures[scenarios.tracks ?? 'default'], expired, check))],
    live: liveHandlers(scenarios.live ?? 'now', expired, check),
  };

  return served.flatMap((endpoint) => handlers[endpoint]);
}

export function readMockScenario(value: string | null): MockScenario {
  return mockScenarios.find((scenario) => scenario === value) ?? 'default';
}

export function readLiveScenario(value: string | null): LiveScenario {
  return liveScenarios.find((scenario) => scenario === value) ?? 'now';
}
