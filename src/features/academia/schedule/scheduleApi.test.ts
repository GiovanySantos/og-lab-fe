import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';

import busy from '../../../../contracts/academy/v1/live-class-schedule.busy.json';
import created from '../../../../contracts/academy/v1/live-class-schedule.created.json';
import scheduleDefault from '../../../../contracts/academy/v1/live-class-schedule.default.json';
import hostBusy from '../../../../contracts/academy/v1/live-class-schedule.host-busy.json';
import hostUnfit from '../../../../contracts/academy/v1/live-class-schedule.host-unfit.json';
import hostUnknown from '../../../../contracts/academy/v1/live-class-schedule.host-unknown.json';
import meetingMissing from '../../../../contracts/academy/v1/live-class-schedule.meeting-missing.json';
import notStarted from '../../../../contracts/academy/v1/live-class-schedule.not-started.json';
import stale from '../../../../contracts/academy/v1/live-class-schedule.stale.json';
import started from '../../../../contracts/academy/v1/live-class-schedule.started.json';
import zoomEmailInUse from '../../../../contracts/academy/v1/live-class-schedule.zoom-email-in-use.json';
import zoomEmailTaken from '../../../../contracts/academy/v1/live-class-schedule.zoom-email-taken.json';
import zoomUnavailable from '../../../../contracts/academy/v1/live-class-schedule.zoom-unavailable.json';
import notFound from '../../../../contracts/academy/v1/not-found.json';
import { HttpError } from '../../../lib/http';
import {
  dropScheduledClass,
  isGone,
  scheduleFailureMessage,
  scheduleFailureMessages,
  scheduleKey,
  scheduleRefusals,
  storeScheduledClass,
} from './scheduleApi';
import { type Schedule, parseSchedule, parseScheduledClassBody } from './scheduleContract';

describe('a write that failed', () => {
  it.each([
    ['hostBusy', hostBusy],
    ['hostUnknown', hostUnknown],
    ['hostUnfit', hostUnfit],
    ['zoomEmailTaken', zoomEmailTaken],
    ['zoomEmailInUse', zoomEmailInUse],
    ['stale', stale],
    ['started', started],
    ['notStarted', notStarted],
    ['busy', busy],
    ['meetingMissing', meetingMissing],
    ['zoomUnavailable', zoomUnavailable],
  ] as const)('tells the refusal %s by its status and exact text', (name, fixture) => {
    expect({ status: scheduleRefusals[name].status, error: scheduleRefusals[name].error }).toEqual({
      status: fixture.status,
      error: fixture.body.error,
    });
    expect(scheduleFailureMessage(new HttpError(fixture.status, fixture.body.error))).toBe(scheduleRefusals[name].text);
  });

  it('says what is gone, and does not say that nothing was saved when the answer never came', () => {
    const gone = new HttpError(notFound.status, notFound.body.error);

    expect(isGone(gone)).toBe(true);
    expect(scheduleFailureMessage(gone)).toBe('Esta aula não existe mais. A lista foi atualizada.');
    expect(scheduleFailureMessage(new TypeError('Failed to fetch'))).toBe(
      'A resposta não chegou. Confira na agenda se a mudança foi feita.',
    );
  });

  it.each([400, 403, 404, 409, 429, 500, 503])('keeps room in the dialogs for its text with a %i', (status) => {
    expect(scheduleFailureMessages).toContain(scheduleFailureMessage(new HttpError(status, 'boom')));
  });
});

describe('the schedule in the cache', () => {
  const stored = (client: QueryClient) => client.getQueryData<Schedule>(scheduleKey)?.liveClasses.map(({ id }) => id);
  const liveClass = parseScheduledClassBody(created.body);

  it('takes a saved class in its place by the start, once', () => {
    const client = new QueryClient();
    client.setQueryData(scheduleKey, parseSchedule(scheduleDefault.body));
    const [first, second, third] = stored(client) ?? [];

    storeScheduledClass(client, liveClass);
    expect(stored(client)).toEqual([first, second, third, liveClass.id]);

    storeScheduledClass(client, { ...liveClass, startsAt: '2026-11-13T08:00:00-03:00' });
    expect(stored(client)).toEqual([first, liveClass.id, second, third]);
  });

  it('lets a cancelled class go, and makes up no schedule that was never read', () => {
    const client = new QueryClient();
    storeScheduledClass(client, liveClass);
    dropScheduledClass(client, liveClass.id);
    expect(stored(client)).toBeUndefined();

    client.setQueryData(scheduleKey, parseSchedule(scheduleDefault.body));
    const [first, second, third] = stored(client) ?? [];
    dropScheduledClass(client, second ?? '');
    expect(stored(client)).toEqual([first, third]);
  });
});
