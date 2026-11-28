import { getResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import unauthorized from '../../contracts/auth/v1/unauthorized.json';
import { readDevAuthSource } from '../features/auth/authConfig';
import { liveJoinPath } from '../features/live/livePaths';
import { devHandlers } from './devHandlers';
import {
  type LiveJoinScenario,
  liveHandlers,
  liveJoinFixtures,
  readLiveJoinScenario,
  readMeetingScenario,
} from './liveHandlers';
import { issueMockSession } from './mockSessions';

const classId = 'lvc_4h7q1r';

function joinRequest(token?: string): Request {
  const headers: Record<string, string> = token === undefined ? {} : { Authorization: `Bearer ${token}` };
  return new Request(new URL(liveJoinPath(classId), window.location.origin), { method: 'POST', headers });
}

const scenarios = Object.keys(liveJoinFixtures).flatMap((name) => {
  const scenario = readLiveJoinScenario(name);
  return scenario === name ? [scenario] : [];
});

describe('liveHandlers', () => {
  it('covers each fixture of contracts/live/v1', () => {
    expect(scenarios).toEqual(['default', 'forbidden', 'not-found', 'not-live', 'rate-limited', 'unavailable']);
  });

  it.each(scenarios)('answers the %s scenario with its fixture, headers included', async (scenario: LiveJoinScenario) => {
    const fixture = liveJoinFixtures[scenario];
    const token = issueMockSession().accessToken;

    const response = await getResponse(liveHandlers({ liveJoin: scenario }), joinRequest(token));

    expect(response?.status).toBe(fixture.status);
    await expect(response?.json()).resolves.toEqual(fixture.body);
    for (const [name, value] of Object.entries(fixture.headers)) {
      expect(response?.headers.get(name)).toBe(value);
    }
  });

  it.each([
    ['no token', undefined],
    ['a token the auth mock never issued', 'not-a-live-token'],
  ])('answers the 401 with no-store to %s', async (_case, token) => {
    const response = await getResponse(liveHandlers({ liveJoin: 'default' }), joinRequest(token));

    expect(response?.status).toBe(unauthorized.status);
    expect(response?.headers.get('Cache-Control')).toBe('no-store');
    await expect(response?.json()).resolves.toEqual(unauthorized.body);
  });

  it('answers 401 to a live token in the expired session scenario', async () => {
    const token = issueMockSession().accessToken;

    const response = await getResponse(liveHandlers({ liveJoin: 'default', session: 'expired' }), joinRequest(token));

    expect(response?.status).toBe(401);
  });

  it('reads the scenarios from the address, falling back to default and to the real room', () => {
    expect(readLiveJoinScenario('rate-limited')).toBe('rate-limited');
    expect(readLiveJoinScenario('teapot')).toBe('default');
    expect(readLiveJoinScenario(null)).toBe('default');
    expect(readMeetingScenario('waiting')).toBe('waiting');
    expect(readMeetingScenario('teapot')).toBeNull();
    expect(readMeetingScenario(null)).toBeNull();
  });

  it('serves the join scenario of liveJoin= with the auth mock', async () => {
    const token = issueMockSession().accessToken;
    const handlers = devHandlers(new URLSearchParams('liveJoin=forbidden'), readDevAuthSource({}));

    const response = await getResponse(handlers, joinRequest(token));

    expect(response?.status).toBe(403);
  });
});
