import { describe, expect, it } from 'vitest';

import liveEmpty from '../../../../contracts/academy-live/v1/live.empty.json';
import liveNext from '../../../../contracts/academy-live/v1/live.next.json';
import liveNow from '../../../../contracts/academy-live/v1/live.now.json';
import { ContractError } from './academyContract';
import { academyPaths } from './academyQueries';
import { liveState, parseLiveSummary } from './liveSummaryContract';

const body = liveNow.body;
const [upcoming] = body.upcoming;

function withBody(patch: Record<string, unknown>): unknown {
  return { ...body, ...patch };
}

function withNow(patch: Record<string, unknown>): unknown {
  return withBody({ now: { ...body.now, ...patch } });
}

function withUpcoming(patch: Record<string, unknown>): unknown {
  return withBody({ upcoming: [{ ...upcoming, ...patch }] });
}

describe('the live summary fixtures (academy live v1)', () => {
  it('name the endpoint the app calls, with 200', () => {
    for (const fixture of [liveNow, liveNext, liveEmpty]) {
      expect(fixture.endpoint).toBe(`GET ${academyPaths.live}`);
      expect(fixture.status).toBe(200);
    }
  });

  it('stand for the entrance states 1a, 1b and 1c', () => {
    expect([liveNow, liveNext, liveEmpty].map((fixture) => liveState(parseLiveSummary(fixture.body)))).toEqual([
      'now',
      'next',
      'empty',
    ]);
  });

  it('now: the room open, who is in it, and three classes after it', () => {
    const summary = parseLiveSummary(liveNow.body);

    expect(summary.now).toMatchObject({ id: 'lc-3f9a1c2b7d4e', people: 18, capacity: 50 });
    expect(summary.now?.sample).toHaveLength(4);
    expect(summary.upcoming.map((item) => item.title)).toEqual([
      'Secagem e cura sem mofo',
      'Roda de conversa: primeiro cultivo',
      'Pragas sem veneno',
    ]);
    expect(summary).toMatchObject({ notifyNext: false, canSchedule: false });
  });
});

describe('parseLiveSummary', () => {
  it.each([
    ['a body that is not an object', [], 'body: expected an object'],
    ['a missing now', withBody({ now: undefined }), 'now: expected an object'],
    ['an id of another form', withNow({ id: 'lvc_1' }), 'now.id: expected "lc-"'],
    ['a time with an offset', withNow({ startedAt: '2027-01-07T19:00:00-03:00' }), 'now.startedAt'],
    ['an impossible date', withNow({ startedAt: '2027-02-30T22:00:00Z' }), 'now.startedAt'],
    ['an end before the start', withNow({ endsAt: '2027-01-07T21:00:00Z' }), 'now.endsAt: expected an instant after startedAt'],
    ['more people than places', withNow({ people: 51 }), 'now.people'],
    ['a capacity over 50', withNow({ capacity: 60 }), 'now.capacity'],
    ['five people in the sample', withNow({ sample: [1, 2, 3, 4, 5].map((n) => ({ nickname: `p${String(n)}` })) }), 'now.sample'],
    ['a sample without a nickname', withNow({ sample: [{}] }), 'now.sample[0].nickname'],
    ['a course id that is empty', withNow({ courseId: '' }), 'now.courseId'],
    ['eleven classes', withBody({ upcoming: Array.from({ length: 11 }, () => upcoming) }), 'upcoming: expected an array of at most 10'],
    ['a class listed twice', withBody({ upcoming: [upcoming, upcoming] }), 'upcoming[1].id'],
    ['a class of five minutes', withUpcoming({ durationMinutes: 5 }), 'upcoming[0].durationMinutes'],
    ['a reminder that is not a boolean', withUpcoming({ reminded: 'yes' }), 'upcoming[0].reminded'],
    ['a teacher that is not an object', withUpcoming({ teacher: 'prof_ana' }), 'upcoming[0].teacher: expected an object'],
    ['a missing notifyNext', withBody({ notifyNext: undefined }), 'notifyNext'],
    ['a missing canSchedule', withBody({ canSchedule: null }), 'canSchedule'],
  ])('refuses %s', (_case, data, message) => {
    expect(() => parseLiveSummary(data)).toThrow(ContractError);
    expect(() => parseLiveSummary(data)).toThrow(message);
  });
});
