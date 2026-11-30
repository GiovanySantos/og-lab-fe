import { type JsonBodyType, HttpResponse, delay, http } from 'msw';

import unauthorized from '../../contracts/auth/v1/unauthorized.json';
import joinDefault from '../../contracts/live/v1/join.default.json';
import joinForbidden from '../../contracts/live/v1/join.forbidden.json';
import joinNotFound from '../../contracts/live/v1/join.not-found.json';
import joinNotLive from '../../contracts/live/v1/join.not-live.json';
import joinRateLimited from '../../contracts/live/v1/join.rate-limited.json';
import joinUnavailable from '../../contracts/live/v1/join.unavailable.json';
import type { FakeMeetingScript } from '../features/live/fakeMeetingClient';
import { liveJoinPattern } from '../features/live/livePaths';
import type { LiveTokenCheck, SessionScenario } from './academyHandlers';
import { bearerToken } from './authHandlers';
import { isLiveMockAccessToken } from './mockSessions';

/** The answer to `POST /academy/live-classes/{id}/join`, one per fixture of `contracts/live/v1/`. */
export type LiveJoinScenario =
  | 'default'
  | 'forbidden'
  | 'not-found'
  | 'not-live'
  | 'rate-limited'
  | 'unavailable';

/** What the fake meeting client reports after the join; without one, the real room runs. */
export type MeetingScenario = FakeMeetingScript;

export interface LiveScenarios {
  readonly liveJoin: LiveJoinScenario;
  readonly session?: SessionScenario;
}

interface LiveFixture {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: JsonBodyType;
}

const liveJoinScenarios: readonly LiveJoinScenario[] = [
  'default',
  'forbidden',
  'not-found',
  'not-live',
  'rate-limited',
  'unavailable',
];

const meetingScenarios: readonly MeetingScenario[] = [
  'default',
  'waiting',
  'load-fail',
  'join-fail',
  'expired',
  'closed',
];

export const liveJoinFixtures: Readonly<Record<LiveJoinScenario, LiveFixture>> = {
  default: joinDefault,
  forbidden: joinForbidden,
  'not-found': joinNotFound,
  'not-live': joinNotLive,
  'rate-limited': joinRateLimited,
  unavailable: joinUnavailable,
};

// The contract's «Readings chosen» 5: the 401 sends no-store too, though its fixture has no headers.
const unauthorizedHeaders = { 'Cache-Control': 'no-store' };

/**
 * Serves the live v1 join, headers included, to a live access token only, as the backend
 * must; any other token gets the auth contract's 401.
 */
export function liveHandlers(
  scenarios: LiveScenarios,
  isLiveToken: LiveTokenCheck = isLiveMockAccessToken,
) {
  const fixture = liveJoinFixtures[scenarios.liveJoin];
  const session = scenarios.session ?? 'default';

  return [
    http.post(liveJoinPattern, async ({ request }) => {
      await delay();
      const token = bearerToken(request);

      if (session === 'expired' || token === null || !(await isLiveToken(token))) {
        return HttpResponse.json(unauthorized.body, {
          status: unauthorized.status,
          headers: unauthorizedHeaders,
        });
      }
      return HttpResponse.json(fixture.body, { status: fixture.status, headers: fixture.headers });
    }),
  ];
}

export function readLiveJoinScenario(value: string | null): LiveJoinScenario {
  return liveJoinScenarios.find((scenario) => scenario === value) ?? 'default';
}

/** `null` keeps the real room; any listed value swaps in the fake meeting client. */
export function readMeetingScenario(value: string | null): MeetingScenario | null {
  return meetingScenarios.find((scenario) => scenario === value) ?? null;
}
