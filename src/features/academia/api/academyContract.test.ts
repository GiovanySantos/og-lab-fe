import { describe, expect, it } from 'vitest';

import coursesDefault from '../../../../contracts/academy/v1/courses.default.json';
import coursesEmpty from '../../../../contracts/academy/v1/courses.empty.json';
import coursesError from '../../../../contracts/academy/v1/courses.error.json';
import liveClassesDefault from '../../../../contracts/academy/v1/live-classes.default.json';
import liveClassesEmpty from '../../../../contracts/academy/v1/live-classes.empty.json';
import liveClassesError from '../../../../contracts/academy/v1/live-classes.error.json';
import { ContractError, parseCoursesResponse, parseLiveClassesResponse } from './academyContract';
import { academyPaths } from './academyQueries';

const validCourse = {
  id: 'crs_1',
  title: 'Curso',
  lessonCount: 3,
  progress: { status: 'inProgress', percent: 40 },
};

const validLiveClass = {
  id: 'lvc_1',
  title: 'Aula',
  startsAt: '2026-11-12T19:00:00-03:00',
  status: 'scheduled',
};

describe('academy contract v1 fixtures', () => {
  it('name the endpoint the app calls', () => {
    for (const fixture of [coursesDefault, coursesEmpty, coursesError]) {
      expect(fixture.endpoint).toBe(`GET ${academyPaths.courses}`);
    }
    for (const fixture of [liveClassesDefault, liveClassesEmpty, liveClassesError]) {
      expect(fixture.endpoint).toBe(`GET ${academyPaths.liveClasses}`);
    }
  });

  it('default courses cover the three progress states', () => {
    const { courses } = parseCoursesResponse(coursesDefault.body);

    expect(coursesDefault.status).toBe(200);
    expect(courses.map((course) => course.progress.status)).toEqual([
      'notStarted',
      'inProgress',
      'completed',
    ]);
  });

  it('default live classes cover the live and scheduled states', () => {
    const { liveClasses } = parseLiveClassesResponse(liveClassesDefault.body);

    expect(liveClassesDefault.status).toBe(200);
    expect(new Set(liveClasses.map((liveClass) => liveClass.status))).toEqual(
      new Set(['live', 'scheduled']),
    );
  });

  it('empty scenarios are valid empty lists', () => {
    expect(parseCoursesResponse(coursesEmpty.body).courses).toEqual([]);
    expect(parseLiveClassesResponse(liveClassesEmpty.body).liveClasses).toEqual([]);
  });

  it('error scenarios carry a non-2xx status and an error text', () => {
    for (const fixture of [coursesError, liveClassesError]) {
      expect(fixture.status).toBeGreaterThanOrEqual(400);
      expect(fixture.body.error).not.toHaveLength(0);
    }
  });
});

describe('academy contract v1 validation', () => {
  it.each([
    ['a body that is not an object', []],
    ['a missing list', {}],
    ['an empty title', { courses: [{ ...validCourse, title: '' }] }],
    ['a blank title', { courses: [{ ...validCourse, title: '   ' }] }],
    ['a repeated id', { courses: [validCourse, { ...validCourse, title: 'Outro curso' }] }],
    ['a fractional lesson count', { courses: [{ ...validCourse, lessonCount: 2.5 }] }],
    ['a percent above 100', { courses: [{ ...validCourse, progress: { status: 'completed', percent: 120 } }] }],
    ['an unknown progress status', { courses: [{ ...validCourse, progress: { status: 'paused', percent: 10 } }] }],
  ])('rejects courses with %s', (_case, body) => {
    expect(() => parseCoursesResponse(body)).toThrow(ContractError);
  });

  it.each([
    ['a date without offset', { ...validLiveClass, startsAt: '2026-11-12T19:00:00' }],
    ['a UTC "Z" date instead of the local offset', { ...validLiveClass, startsAt: '2026-11-12T22:00:00Z' }],
    ['a date that is not ISO 8601', { ...validLiveClass, startsAt: '12/11/2026 19:00' }],
    ['a day that does not exist', { ...validLiveClass, startsAt: '2026-02-30T19:00:00-03:00' }],
    ['an hour that does not exist', { ...validLiveClass, startsAt: '2026-11-12T24:00:00-03:00' }],
    ['a minute that does not exist', { ...validLiveClass, startsAt: '2026-11-12T19:60:00-03:00' }],
    ['an ended status, not in v1', { ...validLiveClass, status: 'ended' }],
    ['a numeric id', { ...validLiveClass, id: 42 }],
    ['a blank title', { ...validLiveClass, title: ' \n ' }],
  ])('rejects live classes with %s', (_case, liveClass) => {
    expect(() => parseLiveClassesResponse({ liveClasses: [liveClass] })).toThrow(ContractError);
  });

  it('rejects live classes that repeat an id', () => {
    const repeated = { ...validLiveClass, title: 'Outra aula' };

    expect(() => parseLiveClassesResponse({ liveClasses: [validLiveClass, repeated] })).toThrow(
      ContractError,
    );
  });

  it('accepts a valid body', () => {
    expect(parseCoursesResponse({ courses: [validCourse] }).courses).toHaveLength(1);
    expect(parseLiveClassesResponse({ liveClasses: [validLiveClass] }).liveClasses).toHaveLength(1);
  });

  it('accepts a leap day and trims titles', () => {
    const { liveClasses } = parseLiveClassesResponse({
      liveClasses: [{ ...validLiveClass, title: '  Aula  ', startsAt: '2028-02-29T09:30-03:00' }],
    });

    expect(liveClasses[0]?.title).toBe('Aula');
    expect(liveClasses[0]?.startsAt).toBe('2028-02-29T09:30-03:00');
  });
});
