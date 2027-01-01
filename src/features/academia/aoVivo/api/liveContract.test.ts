import { describe, expect, it } from 'vitest';

import capUpdated from '../../../../../contracts/academy-live/v1/cap.updated.json';
import classCancelled from '../../../../../contracts/academy-live/v1/class.cancelled.json';
import classCreated from '../../../../../contracts/academy-live/v1/class.created.json';
import classReleased from '../../../../../contracts/academy-live/v1/class.released.json';
import courseNotFound from '../../../../../contracts/academy-live/v1/course-not-found.json';
import forbidden from '../../../../../contracts/academy-live/v1/forbidden.json';
import hostNotFound from '../../../../../contracts/academy-live/v1/host-not-found.json';
import invalidInput from '../../../../../contracts/academy-live/v1/invalid-input.json';
import manageDefault from '../../../../../contracts/academy-live/v1/manage.default.json';
import manageEmpty from '../../../../../contracts/academy-live/v1/manage.empty.json';
import notFound from '../../../../../contracts/academy-live/v1/not-found.json';
import notPending from '../../../../../contracts/academy-live/v1/not-pending.json';
import notifyNextCleared from '../../../../../contracts/academy-live/v1/notify-next.cleared.json';
import notifyNextSet from '../../../../../contracts/academy-live/v1/notify-next.set.json';
import previewFits from '../../../../../contracts/academy-live/v1/preview.fits.json';
import previewOver from '../../../../../contracts/academy-live/v1/preview.over.json';
import rateLimited from '../../../../../contracts/academy-live/v1/rate-limited.json';
import reminderCleared from '../../../../../contracts/academy-live/v1/reminder.cleared.json';
import reminderSet from '../../../../../contracts/academy-live/v1/reminder.set.json';
import startsInPast from '../../../../../contracts/academy-live/v1/starts-in-past.json';
import unavailable from '../../../../../contracts/academy-live/v1/unavailable.json';
import { HttpError, NetworkError } from '../../../../lib/httpErrors';
import {
  LiveContractError,
  capBody,
  isCourseId,
  isLiveClassId,
  isLiveRefusal,
  isMonth,
  isNewLiveClassBody,
  isPersonHours,
  liveFailureMessage,
  liveFailureTexts,
  liveRefusals,
  newLiveClassBody,
  parseCapBody,
  parseClassWithMonthBody,
  parseLiveSummary,
  parseManageBody,
  parseManagedClass,
  parseMonth,
  parseNoContent,
  parsePreviewBody,
} from './liveContract';

const refusal = (fixture: { readonly status: number; readonly body: { readonly error: string } }) => new HttpError(fixture.status, fixture.body.error);
const [firstClass] = manageDefault.body.classes;

if (firstClass === undefined) {
  throw new Error('manage.default.json lists no class');
}

/**
 * The summary of the Academia contract's section 4.2. Its fixtures (`live.*.json`) are thread
 * A's to write; until they land, these bodies keep the shape of the section's example, with
 * the class ids of this contract.
 */
const summaryNow = {
  now: {
    id: 'lc-3f9a1c2b7d4e',
    title: 'Plantão de dúvidas: Floração',
    teacher: { nickname: 'prof_ana' },
    courseId: '6f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f',
    startedAt: '2027-01-08T22:00:00Z',
    endsAt: '2027-01-08T23:30:00Z',
    people: 18,
    capacity: 50,
    sample: [{ nickname: 'prof_ana' }, { nickname: 'joao' }],
  },
  upcoming: [
    {
      id: 'lc-8b2e6f0a1c93',
      title: 'Secagem e cura sem mofo',
      teacher: { nickname: 'mestre_leo' },
      courseId: null,
      startsAt: '2027-01-10T18:00:00Z',
      durationMinutes: 120,
      capacity: 50,
      reminded: false,
    },
  ],
  notifyNext: false,
  canSchedule: false,
};
const summaryEmpty = { now: null, upcoming: [], notifyNext: true, canSchedule: true };
const [upcomingClass] = summaryNow.upcoming;

describe('the academy live contract', () => {
  it('reads the summary of section 4.2 in its three states', () => {
    expect(parseLiveSummary(summaryNow)).toEqual(summaryNow);
    expect(parseLiveSummary({ ...summaryNow, now: null })).toEqual({ ...summaryNow, now: null });
    expect(parseLiveSummary(summaryEmpty)).toEqual(summaryEmpty);
  });

  it.each([
    ['a summary with another key', { ...summaryEmpty, more: 1 }],
    ['an upcoming that is not a list', { ...summaryEmpty, upcoming: {} }],
    ['eleven upcoming classes', { ...summaryEmpty, upcoming: Array.from({ length: 11 }, () => upcomingClass) }],
    ['a notifyNext that is not boolean', { ...summaryEmpty, notifyNext: 'yes' }],
    ['a now with a missing key', { ...summaryNow, now: { id: summaryNow.now.id } }],
    ['a now with an undefined sample', { ...summaryNow, now: { ...summaryNow.now, sample: undefined } }],
    ['a now with a bad id', { ...summaryNow, now: { ...summaryNow.now, id: 'lc-floracao' } }],
    ['a now with a bad instant', { ...summaryNow, now: { ...summaryNow.now, startedAt: 'logo' } }],
    ['a now over 50 people', { ...summaryNow, now: { ...summaryNow.now, capacity: 51 } }],
    ['a now with five in the sample', { ...summaryNow, now: { ...summaryNow.now, sample: Array.from({ length: 5 }, () => ({ nickname: 'a' })) } }],
    ['a now whose sample is not a list', { ...summaryNow, now: { ...summaryNow.now, sample: {} } }],
    ['a now with a nameless teacher', { ...summaryNow, now: { ...summaryNow.now, teacher: { nickname: '' } } }],
    ['a now with an empty course id', { ...summaryNow, now: { ...summaryNow.now, courseId: '' } }],
    ['a now with a fractional count', { ...summaryNow, now: { ...summaryNow.now, people: 1.5 } }],
    ['an upcoming with another key', { ...summaryEmpty, upcoming: [{ ...upcomingClass, more: 1 }] }],
    ['an upcoming of 20 minutes', { ...summaryEmpty, upcoming: [{ ...upcomingClass, durationMinutes: 20 }] }],
    ['an upcoming of 50 minutes', { ...summaryEmpty, upcoming: [{ ...upcomingClass, durationMinutes: 50 }] }],
    ['an upcoming with a long title', { ...summaryEmpty, upcoming: [{ ...upcomingClass, title: 'a'.repeat(81) }] }],
    ['an upcoming whose reminded is not boolean', { ...summaryEmpty, upcoming: [{ ...upcomingClass, reminded: 1 }] }],
  ])('refuses %s', (_case, body) => {
    expect(() => parseLiveSummary(body)).toThrow(LiveContractError);
  });

  it('reads the management fixtures as they are', () => {
    expect(parseManageBody(manageDefault.body)).toEqual(manageDefault.body);
    expect(parseManageBody(manageEmpty.body)).toEqual(manageEmpty.body);
  });

  it.each([
    ['a body with another key', { ...manageEmpty.body, more: 1 }],
    ['a flag that is not boolean', { ...manageEmpty.body, canRelease: 'no' }],
    ['classes that are not a list', { ...manageEmpty.body, classes: {} }],
    ['a host without a nickname', { ...manageEmpty.body, hosts: [{}] }],
    ['a course with an id off the uuid', { ...manageEmpty.body, courses: [{ id: 'c-tecnicas', title: 'Técnicas' }] }],
    ['a month with another key', { ...manageEmpty.body, month: { ...manageEmpty.body.month, more: 1 } }],
    ['a month off its form', { ...manageEmpty.body, month: { ...manageEmpty.body.month, month: '2027-13' } }],
    ['a month with two decimals', { ...manageEmpty.body, month: { ...manageEmpty.body.month, used: 1.25 } }],
    ['a negative month', { ...manageEmpty.body, month: { ...manageEmpty.body.month, free: -1 } }],
  ])('refuses %s', (_case, body) => {
    expect(() => parseManageBody(body)).toThrow(LiveContractError);
  });

  it.each([
    ['another key', { ...firstClass, more: 1 }],
    ['an unknown status', { ...firstClass, status: 'live' }],
    ['an unknown release', { ...firstClass, release: 'maybe' }],
    ['person-hours with two decimals', { ...firstClass, personHours: 41.25 }],
    ['a capacity of one', { ...firstClass, capacity: 1 }],
    ['a canCancel that is not boolean', { ...firstClass, canCancel: 'yes' }],
    ['a host with another key', { ...firstClass, host: { nickname: 'a', id: 1 } }],
  ])('refuses a managed class with %s', (_case, value) => {
    expect(() => parseManagedClass(value)).toThrow(LiveContractError);
  });

  it('reads the preview, the created and the released class and the cap as the fixtures have them', () => {
    expect(parsePreviewBody(previewFits.body)).toEqual(previewFits.body);
    expect(parsePreviewBody(previewOver.body)).toEqual(previewOver.body);
    expect(() => parsePreviewBody({ ...previewFits.body, fits: 'yes' })).toThrow(LiveContractError);
    expect(() => parsePreviewBody({ ...previewFits.body, personHours: -1 })).toThrow(LiveContractError);
    expect(classCreated.status).toBe(201);
    expect(parseClassWithMonthBody(classCreated.body)).toEqual(classCreated.body);
    expect(parseClassWithMonthBody(classReleased.body)).toEqual(classReleased.body);
    expect(() => parseClassWithMonthBody({ class: classCreated.body.class })).toThrow(LiveContractError);
    expect(parseCapBody(capUpdated.body)).toEqual(capUpdated.body.month);
    expect(() => parseCapBody({ month: capUpdated.body.month, cap: 1 })).toThrow(LiveContractError);
    expect(parseMonth(capUpdated.body.month)).toEqual(capUpdated.body.month);
  });

  it('reads every 204 of the contract as no content', () => {
    for (const fixture of [reminderSet, reminderCleared, notifyNextSet, notifyNextCleared, classCancelled]) {
      expect(fixture.status).toBe(204);
      expect(parseNoContent(fixture.body)).toBeNull();
    }
    expect(() => parseNoContent({})).toThrow(LiveContractError);
  });

  it('tells ids, months and person-hours by their shapes', () => {
    expect(isLiveClassId('lc-5d7c4a9e2f10')).toBe(true);
    expect(isLiveClassId('lc-5D7C4A9E2F10')).toBe(false);
    expect(isLiveClassId('notify-next')).toBe(false);
    expect(isCourseId('6f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f')).toBe(true);
    expect(isCourseId('6F1C2D3E-4A5B-4C6D-8E7F-0A1B2C3D4E5F')).toBe(false);
    expect(isMonth('2027-01')).toBe(true);
    expect(isMonth('2027-1')).toBe(false);
    expect(isPersonHours(41.5)).toBe(true);
    expect(isPersonHours(0.1 + 0.2)).toBe(true);
    expect(isPersonHours(Number.POSITIVE_INFINITY)).toBe(false);
    expect(isPersonHours('1')).toBe(false);
  });

  const entry = {
    title: 'Roda de conversa: primeiro cultivo',
    courseId: null,
    hostNickname: 'prof_ana',
    startsAt: '2027-01-13T20:00:00-03:00',
    durationMinutes: 60,
    capacity: 50,
  };

  it('sends the scheduling body and the cap with the contract keys', () => {
    expect(newLiveClassBody(entry)).toEqual(entry);
    expect(isNewLiveClassBody(newLiveClassBody(entry))).toBe(true);
    expect(isNewLiveClassBody({ ...entry, courseId: '6f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f', startsAt: '2027-01-13T23:00:00Z' })).toBe(true);
    expect(capBody(1080)).toEqual({ personHours: 1080 });
  });

  it.each([
    ['another key', { ...entry, more: 1 }],
    ['a title with spaces around it', { ...entry, title: ' Roda ' }],
    ['a title with a control character', { ...entry, title: 'Roda\u200b' }],
    ['an empty title', { ...entry, title: '' }],
    ['a title that is not text', { ...entry, title: 7 }],
    ['a course id off the uuid', { ...entry, courseId: 'c-1' }],
    ['no host', { ...entry, hostNickname: '' }],
    ['an instant without an offset', { ...entry, startsAt: '2027-01-13T20:00:00' }],
    ['an instant with seconds', { ...entry, startsAt: '2027-01-13T20:00:30-03:00' }],
    ['an instant that is not text', { ...entry, startsAt: 1 }],
    ['an impossible instant', { ...entry, startsAt: '2027-13-45T20:00:00Z' }],
    ['a duration of 25 minutes', { ...entry, durationMinutes: 25 }],
    ['a capacity of 51', { ...entry, capacity: 51 }],
  ])('tells a scheduling body with %s apart', (_case, body) => {
    expect(isNewLiveClassBody(body)).toBe(false);
  });

  it('pins each refusal to its fixture', () => {
    expect(liveRefusals.notFound).toEqual({ status: notFound.status, error: notFound.body.error });
    expect(liveRefusals.forbidden).toEqual({ status: forbidden.status, error: forbidden.body.error });
    expect(liveRefusals.hostNotFound).toEqual({ status: hostNotFound.status, error: hostNotFound.body.error });
    expect(liveRefusals.courseNotFound).toEqual({ status: courseNotFound.status, error: courseNotFound.body.error });
    expect(liveRefusals.startsInPast).toEqual({ status: startsInPast.status, error: startsInPast.body.error });
    expect(liveRefusals.notPending).toEqual({ status: notPending.status, error: notPending.body.error });
    expect(isLiveRefusal(refusal(notPending), 'notPending')).toBe(true);
    expect(isLiveRefusal(refusal(startsInPast), 'notPending')).toBe(false);
  });

  it.each([
    [refusal(notFound), liveFailureTexts.notFound],
    [refusal(forbidden), liveFailureTexts.forbidden],
    [refusal(hostNotFound), liveFailureTexts.hostNotFound],
    [refusal(courseNotFound), liveFailureTexts.courseNotFound],
    [refusal(startsInPast), liveFailureTexts.startsInPast],
    [refusal(notPending), liveFailureTexts.notPending],
    [refusal(invalidInput), liveFailureTexts.invalidInput],
    [refusal(rateLimited), liveFailureTexts.rateLimited],
    [refusal(unavailable), liveFailureTexts.unavailable],
    [new NetworkError('offline'), liveFailureTexts.unavailable],
  ])('says %s in Portuguese', (error, text) => {
    expect(liveFailureMessage(error)).toBe(text);
  });
});
