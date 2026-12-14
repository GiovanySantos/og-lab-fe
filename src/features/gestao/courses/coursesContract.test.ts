import { describe, expect, it } from 'vitest';

import adminCourseCreated from '../../../../contracts/academy/v1/admin-course.created.json';
import adminCourseDefault from '../../../../contracts/academy/v1/admin-course.default.json';
import adminCoursesDefault from '../../../../contracts/academy/v1/admin-courses.default.json';
import adminCoursesNotSetUp from '../../../../contracts/academy/v1/admin-courses.not-set-up.json';
import courseEmpty from '../../../../contracts/academy/v1/course-empty.json';
import coverInvalid from '../../../../contracts/academy/v1/cover-invalid.json';
import lastLesson from '../../../../contracts/academy/v1/last-lesson.json';
import notFound from '../../../../contracts/academy/v1/not-found.json';
import stale from '../../../../contracts/academy/v1/stale.json';
import videoCheck from '../../../../contracts/academy/v1/video-check.default.json';
import videoNotPlayable from '../../../../contracts/academy/v1/video-not-playable.json';
import videoNotReady from '../../../../contracts/academy/v1/video-not-ready.json';
import videoNotShared from '../../../../contracts/academy/v1/video-not-shared.json';
import videoPublic from '../../../../contracts/academy/v1/video-public.json';
import videoUnavailable from '../../../../contracts/academy/v1/video-unavailable.json';
import { HttpError } from '../../../lib/http';
import { ContractError } from '../../academia/api/contractReaders';
import { adminFailureMessage } from '../api/adminErrors';
import { courseFailureMessage, courseRefusals } from './coursesApi';
import { parseAdminCourseBody, parseAdminCourses, parseVideoCheck } from './coursesContract';

const [course] = adminCoursesDefault.body.courses;
const failure = ({ status, body }: { readonly status: number; readonly body: { readonly error: string } }) =>
  new HttpError(status, body.error);

describe('the courses management contract', () => {
  it('reads the courses, drafts too, and whom the files are shared with', () => {
    const { courses, driveAccount } = parseAdminCourses(adminCoursesDefault.body);

    expect(courses).toEqual(adminCoursesDefault.body.courses);
    expect(new Set(courses.map(({ status }) => status))).toEqual(new Set(['published', 'draft']));
    expect(driveAccount).toBe(adminCoursesDefault.body.driveAccount);
    expect(parseAdminCourses(adminCoursesNotSetUp.body).driveAccount).toBeNull();
  });

  it('reads one course and a checked video', () => {
    expect(parseAdminCourseBody(adminCourseDefault.body)).toEqual(adminCourseDefault.body.course);
    expect(parseAdminCourseBody(adminCourseCreated.body)).toEqual(adminCourseCreated.body.course);
    expect(parseVideoCheck(videoCheck.body)).toEqual(videoCheck.body.video);
  });

  it.each([
    ['an unknown status', { status: 'archived' }],
    ['no lessons', { lessons: undefined }],
    ['a lesson with no length', { lessons: [{ ...course?.lessons[0], durationSeconds: 0 }] }],
  ])('rejects a course with %s', (_case, change) => {
    expect(() => parseAdminCourseBody({ course: { ...course, ...change } })).toThrow(ContractError);
  });

  it.each([
    ['notShared', videoNotShared],
    ['notPlayable', videoNotPlayable],
    ['notReady', videoNotReady],
    ['public', videoPublic],
    ['videoUnavailable', videoUnavailable],
    ['coverInvalid', coverInvalid],
    ['courseEmpty', courseEmpty],
    ['lastLesson', lastLesson],
    ['stale', stale],
  ] as const)('tells the refusal %s by its status and exact text', (name, fixture) => {
    expect({ status: courseRefusals[name].status, error: courseRefusals[name].error }).toEqual({
      status: fixture.status,
      error: fixture.body.error,
    });
    expect(courseFailureMessage(failure(fixture))).toBe(courseRefusals[name].text);
  });

  it('has a text for what is gone, and the common ones for the rest', () => {
    const other = new HttpError(500, 'boom');

    expect(courseFailureMessage(failure(notFound))).toBe('Este curso ou esta aula não existe mais. A lista foi atualizada.');
    expect(courseFailureMessage(other)).toBe(adminFailureMessage(other));
  });
});
