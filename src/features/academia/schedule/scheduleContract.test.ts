import { describe, expect, it } from 'vitest';

import created from '../../../../contracts/academy/v1/live-class-schedule.created.json';
import scheduleDefault from '../../../../contracts/academy/v1/live-class-schedule.default.json';
import edited from '../../../../contracts/academy/v1/live-class-schedule.edited.json';
import notSetUp from '../../../../contracts/academy/v1/live-class-schedule.not-set-up.json';
import teacher from '../../../../contracts/academy/v1/live-class-schedule.teacher.json';
import { ContractError } from '../api/contractReaders';
import { parseSchedule, parseScheduledClassBody } from './scheduleContract';

const validClass = scheduleDefault.body.liveClasses[0];

function withClass(change: Readonly<Record<string, unknown>>) {
  return { ...scheduleDefault.body, liveClasses: [{ ...validClass, ...change }] };
}

describe('live class schedule fixtures (academy contract v1)', () => {
  it("an admin's schedule covers a class under way, their own and one with no teacher", () => {
    const { liveClasses, teachers, zoomReady } = parseSchedule(scheduleDefault.body);

    expect(scheduleDefault.status).toBe(200);
    expect(liveClasses).toEqual(scheduleDefault.body.liveClasses);
    expect(new Set(liveClasses.map(({ status }) => status))).toEqual(new Set(['live', 'scheduled']));
    expect(liveClasses.map(({ isMine }) => isMine)).toEqual([false, true, false]);
    expect(liveClasses.at(-1)?.host).toBeNull();
    expect(teachers).toEqual(scheduleDefault.body.teachers);
    expect(zoomReady).toBe(true);
  });

  it("a teacher's schedule holds only their own classes and e-mail", () => {
    const { liveClasses, teachers } = parseSchedule(teacher.body);

    expect(liveClasses.every(({ isMine }) => isMine)).toBe(true);
    expect(teachers).toHaveLength(1);
    expect(liveClasses[0]?.host?.id).toBe(teachers[0]?.id);
  });

  it('says when Zoom is not set up', () => {
    expect(parseSchedule(notSetUp.body)).toMatchObject({ liveClasses: [], zoomReady: false });
  });

  it('a write answers the class, its version grown by an edit', () => {
    expect(created.status).toBe(201);
    expect(parseScheduledClassBody(created.body)).toEqual(created.body.liveClass);
    expect(parseScheduledClassBody(edited.body).version).toBeGreaterThan(scheduleDefault.body.liveClasses[1]?.version ?? 0);
  });
});

describe('live class schedule validation', () => {
  it('takes a teacher with no name', () => {
    const host = { id: 'conta-1', name: null };

    expect(parseSchedule(withClass({ host })).liveClasses[0]?.host).toEqual(host);
  });

  it.each([
    ['a body that is not an object', []],
    ['a missing list of teachers', { ...scheduleDefault.body, teachers: undefined }],
    ['a missing zoomReady', { ...scheduleDefault.body, zoomReady: undefined }],
    ['a repeated class', { ...scheduleDefault.body, liveClasses: [validClass, validClass] }],
    ['a start in UTC', withClass({ startsAt: '2026-11-12T22:00:00Z' })],
    ['an impossible start', withClass({ startsAt: '2026-02-30T19:00:00-03:00' })],
    ['a length of zero', withClass({ durationMinutes: 0 })],
    ['a fractional length', withClass({ durationMinutes: 30.5 })],
    ['an ended class', withClass({ status: 'ended' })],
    ['a version of zero', withClass({ version: 0 })],
    ['a missing teacher', withClass({ host: undefined })],
    ['a missing isMine', withClass({ isMine: undefined })],
    ['a meeting number that is not digits', withClass({ meetingNumber: '812/345?pwd=1' })],
    ['a teacher with no e-mail', { ...scheduleDefault.body, teachers: [{ id: 'conta-1', name: 'Ana', zoomEmail: '' }] }],
  ])('rejects %s', (_, body) => {
    expect(() => parseSchedule(body)).toThrow(ContractError);
  });
});
