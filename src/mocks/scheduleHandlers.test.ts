import { describe, expect, it } from 'vitest';

import forbidden from '../../contracts/academy/v1/forbidden.json';
import invalidInput from '../../contracts/academy/v1/invalid-input.json';
import busy from '../../contracts/academy/v1/live-class-schedule.busy.json';
import scheduleError from '../../contracts/academy/v1/live-class-schedule.error.json';
import hostUnfit from '../../contracts/academy/v1/live-class-schedule.host-unfit.json';
import meetingMissing from '../../contracts/academy/v1/live-class-schedule.meeting-missing.json';
import notStartable from '../../contracts/academy/v1/live-class-schedule.not-startable.json';
import notStarted from '../../contracts/academy/v1/live-class-schedule.not-started.json';
import startFixture from'../../contracts/academy/v1/live-class-schedule.start.json';
import started from '../../contracts/academy/v1/live-class-schedule.started.json';
import zoomUnavailable from '../../contracts/academy/v1/live-class-schedule.zoom-unavailable.json';
import notFound from '../../contracts/academy/v1/not-found.json';
import unauthorized from '../../contracts/auth/v1/unauthorized.json';
import { schedulePaths } from '../features/academia/schedule/scheduleApi';
import { parseSchedule, parseScheduledClassBody } from '../features/academia/schedule/scheduleContract';
import { parseStartResponse } from '../features/live/liveContract';
import { server } from '../test/server';
import { anaId, brunoId, findMockAccount, makeMockTeacher } from './mockDirectory';
import { readScheduleScenario, scheduleHandlers } from './scheduleHandlers';
import { brasiliaInstant } from './scheduleStore';
import { issueMockSession, mockCookie, readSessionScenario, resetMockSessions } from './sessionHandlers';

const [anasId, brunosId] = ['7c000001-3333-4333-8333-000000000001', '7c000001-3333-4333-8333-000000000002'];
const dayMs = 24 * 60 * 60_000;
const draft = () => ({ title: 'Poda', startsAt: brasiliaInstant(Date.now() + 5 * dayMs), durationMinutes: 60 });
const named = { hostId: brunoId, zoomEmail: 'aulas.bruno@example.com' };

function tokenOf(person: 'admin' | 'teacher' | 'member'): string {
  if (person === 'teacher') {
    makeMockTeacher(anaId);
  }
  if (person !== 'admin') {
    return issueMockSession(anaId);
  }
  const bruno = findMockAccount(brunoId);

  if (bruno !== undefined) {
    bruno.mustChangePassword = false;
  }
  return issueMockSession(brunoId);
}

function call(token: string, method: string, path: string = schedulePaths.schedule, body?: unknown) {
  return fetch(path, {
    method,
    headers: { Authorization: `Bearer ${token}` },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

async function expectFixture(response: Response, fixture: { readonly status: number; readonly body: unknown }) {
  expect(response.status).toBe(fixture.status);
  await expect(response.json()).resolves.toEqual(fixture.body);
}

describe('the schedule mock', () => {
  it('answers what the app’s validator reads: every class to an admin, their own to a teacher', async () => {
    const all = parseSchedule(await (await call(tokenOf('admin'), 'GET')).json());
    const own = parseSchedule(await (await call(tokenOf('teacher'), 'GET')).json());

    expect(all.liveClasses).toHaveLength(3);
    expect(all.teachers).toHaveLength(2);
    expect(own.liveClasses.map(({ id, isMine, status }) => ({ id, isMine, status }))).toEqual([
      { id: anasId, isMine: true, status: 'live' },
    ]);
    expect(own.teachers.map(({ id }) => id)).toEqual([anaId]);
  });

  it('refuses a member and a token that is not live', async () => {
    await expectFixture(await call(tokenOf('member'), 'GET'), forbidden);
    await expectFixture(await call('not-a-token', 'GET'), unauthorized);
  });

  it('hides another teacher’s class', async () => {
    const token = tokenOf('teacher');

    await expectFixture(
      await call(token, 'PATCH', schedulePaths.liveClass(brunosId), { ...draft(), expectedVersion: 2 }),
      notFound,
    );
    await expectFixture(await call(token, 'DELETE', schedulePaths.liveClass(brunosId)), notFound);
  });

  it('refuses a teacher who names someone, and an admin who names nobody', async () => {
    await expectFixture(await call(tokenOf('teacher'), 'POST', undefined, { ...draft(), ...named }), invalidInput);
    await expectFixture(await call(tokenOf('admin'), 'POST', undefined, draft()), invalidInput);
  });

  it.each([
    ['no title', { title: ' ' }],
    ['a start with no offset', { startsAt: '2027-01-01T19:00:00Z' }],
    ['a start in the past', { startsAt: '2026-01-01T19:00:00-03:00' }],
    ['a length that is not offered', { durationMinutes: 50 }],
    ['a teacher who may not schedule', { hostId: '00000000-0000-4000-8000-000000000000' }],
  ])('refuses %s', async (_case, change) => {
    await expectFixture(await call(tokenOf('admin'), 'POST', undefined, { ...draft(), ...named, ...change }), invalidInput);
  });

  it('never changes or cancels a class that began', async () => {
    const token = tokenOf('teacher');

    await expectFixture(
      await call(token, 'PATCH', schedulePaths.liveClass(anasId), { ...draft(), expectedVersion: 1 }),
      started,
    );
    await expectFixture(await call(token, 'DELETE', schedulePaths.liveClass(anasId)), started);
  });

  it('gives Zoom’s refusals to the words that ask for them', async () => {
    const token = tokenOf('admin');
    const edit = (title: string) =>
      call(token, 'PATCH', schedulePaths.liveClass(brunosId), { ...draft(), title, expectedVersion: 2 });

    await expectFixture(
      await call(token, 'POST', undefined, { ...draft(), ...named, zoomEmail: 'travado@example.com' }),
      hostUnfit,
    );
    await expectFixture(await edit('Aula ocupada'), busy);
    await expectFixture(await edit('Aula sumida'), meetingMissing);
    await expectFixture(await call(token, 'PATCH', schedulePaths.liveClass(brunosId), draft()), invalidInput);
  });

  it('starts a class for its own teacher only, from 15 minutes before it', async () => {
    const [admin, teacher] = [tokenOf('admin'), tokenOf('teacher')];
    const opened = await call(teacher, 'POST', schedulePaths.start(anasId));

    expect(parseStartResponse(await opened.json())).toEqual(startFixture.body.start);
    await expectFixture(await call(admin, 'POST', schedulePaths.start(anasId)), notFound);
    await expectFixture(await call(admin, 'POST', schedulePaths.start(brunosId)), notStartable);
    await expectFixture(await call(teacher, 'POST', schedulePaths.start(anasId), {}), invalidInput);
  });

  it('never moves a class its teacher opened', async () => {
    const token = tokenOf('admin');
    const soon = { ...draft(), startsAt: brasiliaInstant(Date.now() + 12 * 60_000) };
    const created = await call(token, 'POST', undefined, { ...soon, ...named });
    const { id, version } = parseScheduledClassBody(await created.json());

    expect((await call(token, 'POST', schedulePaths.start(id))).status).toBe(200);
    await expectFixture(
      await call(token, 'PATCH', schedulePaths.liveClass(id), { ...soon, expectedVersion: version }),
      started,
    );
    expect((await call(token, 'DELETE', schedulePaths.liveClass(id))).status).toBe(204);
  });

  it('ends a running class for an admin or its own teacher, and no other', async () => {
    const [admin, teacher] = [tokenOf('admin'), tokenOf('teacher')];

    await expectFixture(await call(teacher, 'POST', schedulePaths.end(brunosId)), notFound);
    await expectFixture(await call(admin, 'POST', schedulePaths.end(brunosId)), notStarted);
    await expectFixture(await call(teacher, 'POST', schedulePaths.end(anasId), {}), invalidInput);
    expect((await call(admin, 'POST', schedulePaths.end(anasId))).status).toBe(204);
    await expectFixture(await call(teacher, 'POST', schedulePaths.end(anasId)), notFound);
    await expectFixture(await call(teacher, 'POST', schedulePaths.start(anasId)), notFound);
  });

  it('plays each scenario', async () => {
    const token = tokenOf('admin');

    server.use(...scheduleHandlers({ schedule: 'error' }));
    await expectFixture(await call(token, 'GET'), scheduleError);
    server.use(...scheduleHandlers({ schedule: 'not-set-up' }));
    expect(parseSchedule(await (await call(token, 'GET')).json()).zoomReady).toBe(false);
    await expectFixture(await call(token, 'POST', schedulePaths.end(anasId)), zoomUnavailable);
    expect((await call(token, 'DELETE', schedulePaths.liveClass(brunosId))).status).toBe(204);
    server.use(...scheduleHandlers({ schedule: 'default', session: 'expired' }));
    await expectFixture(await call(token, 'GET'), unauthorized);
    expect(readScheduleScenario('zoom-error')).toBe('zoom-error');
    expect(readScheduleScenario('other')).toBe('default');
  });
});

describe('the session scenario «teacher»', () => {
  it('starts with Ana remembered, who may schedule', () => {
    resetMockSessions(readSessionScenario('teacher'));

    expect(mockCookie()).not.toBeNull();
    expect(findMockAccount(anaId)?.roleIds).toContain('00000000-0000-4000-8000-000000000301');
  });
});
