import { describe, expect, it } from 'vitest';

import {
  defaultStart,
  lengthText,
  nextScheduleRead,
  roomOpensAt,
  startError,
  startFieldsOf,
  startsAtOf,
  teacherName,
} from './scheduleRules';

const now = Date.parse('2026-12-13T14:00:00-03:00');

describe('the start of a class', () => {
  it('goes from the server to the fields and back, in Brasília', () => {
    const fields = startFieldsOf('2026-12-20T19:30:00-03:00');

    expect(fields).toEqual({ date: '2026-12-20', time: '19:30' });
    expect(startsAtOf(fields)).toBe('2026-12-20T19:30:00-03:00');
    // Some browsers give the seconds too.
    expect(startsAtOf({ date: '2026-12-20', time: '19:30:45' })).toBe('2026-12-20T19:30:00-03:00');
  });

  it.each([
    ['in the afternoon', '2026-12-13T14:00:00-03:00', '2026-12-14'],
    ['late at night, when it is already the next day in UTC', '2026-12-13T22:30:00-03:00', '2026-12-14'],
    ['on the last day of the year', '2026-12-31T10:00:00-03:00', '2027-01-01'],
  ])('is tomorrow at 19h by default, asked %s', (_case, instant, date) => {
    expect(defaultStart(Date.parse(instant))).toEqual({ date, time: '19:00' });
  });

  it.each([
    ['no date', { date: '', time: '19:00' }, 'Escolha a data e o horário.'],
    ['no time', { date: '2026-12-20', time: '' }, 'Escolha a data e o horário.'],
    ['a date that is not one', { date: '2026-13-40', time: '19:00' }, 'Escolha a data e o horário.'],
    ['the past', { date: '2026-12-12', time: '19:00' }, 'Escolha um horário a pelo menos 10 minutos de agora.'],
    ['9 minutes ahead', { date: '2026-12-13', time: '14:09' }, 'Escolha um horário a pelo menos 10 minutos de agora.'],
    ['10 minutes ahead', { date: '2026-12-13', time: '14:10' }, undefined],
    ['180 days ahead', { date: '2027-06-11', time: '14:00' }, undefined],
    ['a minute past 180 days', { date: '2027-06-11', time: '14:01' }, 'Escolha uma data nos próximos 180 dias.'],
  ])('answers for %s', (_case, fields, message) => {
    expect(startError(fields, now)).toBe(message);
  });

  it.each([
    ['2026-11-12T19:00:00-03:00', '2026-11-12T18:45:00-03:00'],
    ['2026-11-12T00:10:00-03:00', '2026-11-11T23:55:00-03:00'],
    ['2027-01-01T00:00:00+02:00', '2026-12-31T23:45:00+02:00'],
  ])('%s lets its teacher in from %s, in the same offset', (startsAt, opensAt) => {
    expect(roomOpensAt(startsAt)).toBe(opensAt);
  });
});

describe('when the schedule is read again by itself', () => {
  const minute = 60_000;
  const at = (minutes: number, status: 'live' | 'scheduled', durationMinutes = 60) => ({
    startsAt: new Date(now + minutes * minute).toISOString(),
    durationMinutes,
    status,
  });

  it.each([
    ['nothing is scheduled', [], false],
    ['a class starts in 5 minutes', [at(90, 'scheduled'), at(5, 'scheduled')], 5 * minute + 1_000],
    ['a running class ends in 10 minutes, before the next starts', [at(-50, 'live'), at(30, 'scheduled')], 10 * minute + 1_000],
    ['the server still says «scheduled» past the start', [at(-1, 'scheduled')], 30_000],
    ['the next change is far away', [at(100 * 24 * 60, 'scheduled')], 24 * 60 * minute],
  ] as const)('%s', (_case, liveClasses, wait) => {
    expect(nextScheduleRead(liveClasses, now)).toBe(wait);
  });
});

describe('the texts', () => {
  it.each([
    [45, '45 min'],
    [60, '1 h'],
    [90, '1 h 30 min'],
    [180, '3 h'],
  ])('writes %i minutes as «%s»', (minutes, text) => {
    expect(lengthText(minutes)).toBe(text);
  });

  it('names a teacher who has no name', () => {
    expect(teacherName({ name: 'Ana Souza' })).toBe('Ana Souza');
    expect(teacherName({ name: null })).toBe('Sem nome');
  });
});
