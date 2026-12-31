import { describe, expect, it } from 'vitest';

import adminAcademyDefault from '../../../../contracts/academy/v1/admin-academy.default.json';
import adminCourseCreated from '../../../../contracts/academy/v1/admin-course.created.json';
import adminCourseDefault from '../../../../contracts/academy/v1/admin-course.default.json';
import adminTrackCreated from '../../../../contracts/academy/v1/admin-track.created.json';
import adminTrackDefault from '../../../../contracts/academy/v1/admin-track.default.json';
import courseDefault from '../../../../contracts/academy/v1/course.default.json';
import courseFree from '../../../../contracts/academy/v1/course.free.json';
import lessonDefault from '../../../../contracts/academy/v1/lesson.default.json';
import progressCompleted from '../../../../contracts/academy/v1/progress.completed.json';
import progressCourseCompleted from '../../../../contracts/academy/v1/progress.course-completed.json';
import progressDefault from '../../../../contracts/academy/v1/progress.default.json';
import teachingDefault from '../../../../contracts/academy/v1/teaching.default.json';
import teachingFirstTime from '../../../../contracts/academy/v1/teaching.first-time.json';
import teachingPaused from '../../../../contracts/academy/v1/teaching.paused.json';
import tracksDefault from '../../../../contracts/academy/v1/tracks.default.json';
import tracksEmpty from '../../../../contracts/academy/v1/tracks.empty.json';
import uploadReady from '../../../../contracts/academy/v1/upload.ready.json';
import uploadReserved from '../../../../contracts/academy/v1/upload.reserved.json';
import videoInvalid from '../../../../contracts/academy/v1/video-invalid.json';
import videoLimitsDefault from '../../../../contracts/academy/v1/video-limits.default.json';
import videoRequestApproved from '../../../../contracts/academy/v1/video-request.approved.json';
import videoRequestCreated from '../../../../contracts/academy/v1/video-request.created.json';
import videoRequestRefused from '../../../../contracts/academy/v1/video-request.refused.json';
import { isRecord } from '../../../lib/json';
import { ContractError } from './academyReaders';
import {
  parseAdminAcademyResponse,
  parseAdminCourseResponse,
  parseAdminTrackResponse,
  parseCourseDetailResponse,
  parseLessonProgressResponse,
  parseLessonResponse,
  parseTeachingResponse,
  parseTracksResponse,
  parseUploadCompleted,
  parseUploadReservation,
  parseVideoInvalid,
  parseVideoLimitsResponse,
  parseVideoRequestResponse,
} from './recordedCoursesContract';

/** A deep copy of a fixture's body, so a case can break one field. */
function copy<T>(value: T): T {
  return structuredClone(value);
}

type Json = Record<string, unknown>;

/** The object at this path of a copied body, to change one of its fields. */
function at(value: unknown, ...keys: (string | number)[]): Json {
  const node = keys.reduce<unknown>((current, key) => {
    if (Array.isArray(current) && typeof key === 'number') {
      return current[key];
    }
    return isRecord(current) && typeof key === 'string' ? current[key] : undefined;
  }, value);

  if (!isMutableRecord(node)) {
    throw new Error(`No object at ${keys.join('.')}`);
  }
  return node;
}

function isMutableRecord(value: unknown): value is Json {
  return isRecord(value);
}

describe('the recorded courses validator reads every success fixture', () => {
  it('reads the tracks and the continue lesson', () => {
    const { continue: next, tracks } = parseTracksResponse(tracksDefault.body);

    expect(next?.lessonNumber).toBe('3.3');
    expect(tracks.map((track) => track.title)).toEqual(['Guia do Cultivador', 'Cursos avulsos', 'Solo vivo e nutrição']);
    expect(tracks.map((track) => track.xpMissing)).toEqual([null, null, 36]);
    expect(tracks[0]?.courses.map((course) => course.status)).toEqual([
      'completed',
      'inProgress',
      'inProgress',
      'notStarted',
      'notStarted',
    ]);
    expect(parseTracksResponse(tracksDefault.body).level).toEqual({ id: 'novato', name: 'Novato', xp: 64 });
    expect(next?.teacher).toEqual({ nickname: 'prof_ana' });
    expect(parseTracksResponse(tracksEmpty.body)).toEqual({
      level: { id: 'novato', name: 'Novato', xp: 64 },
      continue: null,
      tracks: [],
    });
  });

  it('reads a course in order and a free one', () => {
    const course = parseCourseDetailResponse(courseDefault.body);

    expect(course.modules.map((module) => module.title)).toEqual(['Primeiros passos', 'Manejo', 'Poda']);
    expect(course.modules.flatMap((module) => module.lessons.map((lesson) => lesson.number))).toEqual([
      '3.1',
      '3.2',
      '3.3',
      '3.4',
      '3.5',
    ]);
    expect(course.modules[2]?.lockedReason).toBe('previousModule');
    expect(course.progress).toEqual({ completedLessons: 2, lessons: 5, percent: 40 });

    const free = parseCourseDetailResponse(courseFree.body);
    expect(free.progression).toBe('free');
    expect([free.teacher, free.coverUrl, free.supportText, free.audience]).toEqual([null, null, null, null]);
  });

  it('reads a lesson and its video address', () => {
    const lesson = parseLessonResponse(lessonDefault.body);

    expect(lesson.videoUrl).toMatch(/^\/academy\/videos\//);
    expect(lesson.siblings.map((sibling) => sibling.number)).toEqual(['3.3', '3.4']);
    expect(lesson.nextModule?.locked).toBe(true);
    expect(lessonDefault.headers['Set-Cookie']).toContain(`Path=${lesson.videoUrl};`);
  });

  it('reads the progress answers', () => {
    expect(parseLessonProgressResponse(progressDefault.body).xpGained).toBe(0);
    expect(parseLessonProgressResponse(progressCompleted.body).xpGained).toBe(2);
    expect(parseLessonProgressResponse(progressCourseCompleted.body)).toMatchObject({ xpGained: 17, courseCompleted: true });
  });

  it("reads a teacher's page, requests and uploads", () => {
    expect(parseTeachingResponse(teachingDefault.body).requests.map((request) => request.status)).toEqual([
      'pending',
      'approved',
      'refused',
      'uploaded',
    ]);
    expect(parseTeachingResponse(teachingFirstTime.body).termAccepted).toBe(false);
    expect(parseTeachingResponse(teachingPaused.body).space.paused).toBe(true);
    expect(parseVideoRequestResponse(videoRequestCreated.body).status).toBe('pending');
    expect(parseVideoRequestResponse(videoRequestApproved.body).expiresAt).not.toBeNull();
    expect(parseVideoRequestResponse(videoRequestRefused.body).reason).not.toBeNull();
    expect(parseUploadReservation(uploadReserved.body)).toMatchObject({ partSize: 10_485_760, partCount: 18 });
    expect(parseUploadCompleted(uploadReady.body)).toEqual({ state: 'ready' });
    expect(parseVideoInvalid(videoInvalid.body).reason).toBe('notFaststart');
  });

  it('reads the management answers', () => {
    const academy = parseAdminAcademyResponse(adminAcademyDefault.body);

    expect(academy.space.storedSeconds).toBe(14_700);
    expect(academy.requests.slice(0, 2).map((request) => request.title)).toEqual(['Manejo de pragas', 'Cronograma de floração']);
    expect(academy.tracks.map((track) => track.status)).toEqual(['published', 'published', 'published', 'draft']);
    expect(parseAdminTrackResponse(adminTrackDefault.body).courses).toHaveLength(5);
    expect(parseAdminTrackResponse(adminTrackCreated.body).courses).toEqual([]);
    expect(parseAdminCourseResponse(adminCourseDefault.body).modules[2]?.lessons[1]?.videoState).toBe('uploading');
    expect(parseAdminCourseResponse(adminCourseCreated.body)).toMatchObject({ trackId: null, position: null, modules: [] });
    expect(parseVideoLimitsResponse(videoLimitsDefault.body).maxVideosPerModule).toBe(10);
  });
});

describe('the recorded courses validator refuses what is off-contract', () => {
  const cases: [string, () => unknown][] = [
    ['an extra key', () => parseTracksResponse({ ...tracksEmpty.body, more: 1 })],
    ['a body that is not an object', () => parseTracksResponse([])],
    ['a tracks page without the level', () => parseTracksResponse({ continue: null, tracks: [] })],
    ['a fractional XP', () => {
      const body = copy(tracksDefault.body);
      at(body, 'level')['xp'] = 6.4;
      return parseTracksResponse(body);
    }],
    ['a continue lesson with a module number', () => {
      const body = copy(tracksDefault.body);
      at(body, 'continue')['moduleNumber'] = 2;
      return parseTracksResponse(body);
    }],
    ['a locked track without the XP missing', () => {
      const body = copy(tracksDefault.body);
      at(body, 'tracks', 2)['xpMissing'] = null;
      return parseTracksResponse(body);
    }],
    ['a lesson number that is not n.n', () => {
      const body = copy(tracksDefault.body);
      at(body, 'continue')['lessonNumber'] = '3';
      return parseTracksResponse(body);
    }],
    ['a level id with capitals', () => {
      const body = copy(tracksDefault.body);
      at(body, 'tracks', 0)['levelId'] = 'Novato';
      return parseTracksResponse(body);
    }],
    ['a cover outside media', () => {
      const body = copy(tracksDefault.body);
      at(body, 'tracks', 0, 'courses', 0)['coverUrl'] = 'https://example.com/a.jpg';
      return parseTracksResponse(body);
    }],
    ['an id that is not a UUID', () => {
      const body = copy(tracksDefault.body);
      at(body, 'tracks', 0)['id'] = 'trk_1';
      return parseTracksResponse(body);
    }],
    ['a repeated id', () => {
      const body = copy(tracksDefault.body);
      at(body, 'tracks', 1)['id'] = at(body, 'tracks', 0)['id'];
      return parseTracksResponse(body);
    }],
    ['more completed lessons than lessons', () => {
      const body = copy(tracksDefault.body);
      at(body, 'tracks', 0, 'courses', 0)['completedLessons'] = 9;
      return parseTracksResponse(body);
    }],
    ['a 100 % course with lessons left', () => {
      const body = copy(courseDefault.body);
      at(body, 'course', 'progress')['percent'] = 100;
      return parseCourseDetailResponse(body);
    }],
    ['a locked module without a reason', () => {
      const body = copy(courseDefault.body);
      at(body, 'course', 'modules', 2)['lockedReason'] = null;
      return parseCourseDetailResponse(body);
    }],
    ['a description that is not a string', () => {
      const body = copy(courseDefault.body);
      at(body, 'course')['description'] = null;
      return parseCourseDetailResponse(body);
    }],
    ['a position past the track', () => {
      const body = copy(courseDefault.body);
      at(body, 'course', 'positionInTrack')['position'] = 6;
      return parseCourseDetailResponse(body);
    }],
    ['an unknown progression', () => {
      const body = copy(courseDefault.body);
      at(body, 'course')['progression'] = 'modules_in_order';
      return parseCourseDetailResponse(body);
    }],
    ['a video address elsewhere', () => {
      const body = copy(lessonDefault.body);
      at(body, 'lesson')['videoUrl'] = '/academy/lessons/x/video';
      return parseLessonResponse(body);
    }],
    ['a fractional position', () => {
      const body = copy(lessonDefault.body);
      at(body, 'lesson')['positionSeconds'] = 1.5;
      return parseLessonResponse(body);
    }],
    ['a title that is not a string', () => {
      const body = copy(tracksDefault.body);
      at(body, 'tracks', 0)['title'] = 7;
      return parseTracksResponse(body);
    }],
    ['a non-boolean completion', () => parseLessonProgressResponse({ ...progressDefault.body, completed: 'no' })],
    ['an XP gain the contract never gives', () => parseLessonProgressResponse({ ...progressCompleted.body, xpGained: 15 })],
    ['a completed course on a lesson not completed', () =>
      parseLessonProgressResponse({ ...progressDefault.body, courseCompleted: true })],
    ['an approved request without its expiry', () => {
      const body = copy(videoRequestApproved.body);
      at(body, 'request')['expiresAt'] = null;
      return parseVideoRequestResponse(body);
    }],
    ['an instant without milliseconds', () => {
      const body = copy(videoRequestCreated.body);
      at(body, 'request')['createdAt'] = '2026-12-30T13:20:00Z';
      return parseVideoRequestResponse(body);
    }],
    ['an instant that does not exist', () => {
      const body = copy(videoRequestCreated.body);
      at(body, 'request')['createdAt'] = '2026-02-30T13:20:00.000Z';
      return parseVideoRequestResponse(body);
    }],
    ['an unknown video state', () => {
      const body = copy(teachingDefault.body);
      at(body, 'requests', 1)['videoState'] = 'deleted';
      return parseTeachingResponse(body);
    }],
    ['a limit above its cap', () => parseVideoLimitsResponse({ limits: { ...videoLimitsDefault.body.limits, maxVideosPerModule: 31 } })],
    ['a module limit of zero', () => {
      const body = copy(teachingDefault.body);
      at(body, 'courses', 0, 'modules', 0)['limit'] = 0;
      return parseTeachingResponse(body);
    }],
    ['a reservation with no part', () => parseUploadReservation({ ...uploadReserved.body, partCount: 0 })],
    ['an upload in another state', () => parseUploadCompleted({ state: 'checking' })],
    ['an unknown check reason', () => parseVideoInvalid({ ...videoInvalid.body, reason: 'tooBig' })],
    ['an empty error text', () => parseVideoInvalid({ ...videoInvalid.body, error: '' })],
    ['more lessons with video than lessons', () => {
      const body = copy(adminAcademyDefault.body);
      at(body, 'tracks', 0, 'courses', 0)['lessonsWithVideo'] = 5;
      return parseAdminAcademyResponse(body);
    }],
    ['a space without its stored seconds', () => {
      const body = copy(adminAcademyDefault.body);
      delete at(body, 'space')['storedSeconds'];
      return parseAdminAcademyResponse(body);
    }],
    ['a track of an unknown status', () => {
      const body = copy(adminTrackDefault.body);
      at(body, 'track')['status'] = 'archived';
      return parseAdminTrackResponse(body);
    }],
    ['a course in a track without a position', () => {
      const body = copy(adminCourseDefault.body);
      at(body, 'course')['position'] = null;
      return parseAdminCourseResponse(body);
    }],
    ['an audience with nothing in it', () => {
      const body = copy(adminCourseDefault.body);
      at(body, 'course')['audience'] = { levelAndPlan: null, roleIds: [] };
      return parseAdminCourseResponse(body);
    }],
    ['an audience that repeats a role', () => {
      const body = copy(adminCourseDefault.body);
      const role = '1b2c3d4e-5f60-4a7b-8c9d-0e1f2a3b4c5d';
      at(body, 'course')['audience'] = { levelAndPlan: null, roleIds: [role, role] };
      return parseAdminCourseResponse(body);
    }],
    ['an audience whose roles are not a list', () => {
      const body = copy(adminCourseDefault.body);
      at(body, 'course')['audience'] = { levelAndPlan: null, roleIds: 'mestre' };
      return parseAdminCourseResponse(body);
    }],
    ['a version of zero', () => {
      const body = copy(adminCourseDefault.body);
      at(body, 'course', 'modules', 0)['version'] = 0;
      return parseAdminCourseResponse(body);
    }],
    ['a lesson visibility that is not a boolean', () => {
      const body = copy(adminCourseDefault.body);
      at(body, 'course', 'modules', 0, 'lessons', 0)['visible'] = 1;
      return parseAdminCourseResponse(body);
    }],
  ];

  it.each(cases)('refuses %s', (_case, parse) => {
    expect(parse).toThrow(ContractError);
  });

  it('accepts an audience of roles alone', () => {
    const body = copy(adminCourseDefault.body);
    const role = '1b2c3d4e-5f60-4a7b-8c9d-0e1f2a3b4c5d';
    at(body, 'course')['audience'] = { levelAndPlan: null, roleIds: [role] };

    expect(parseAdminCourseResponse(body).audience).toEqual({ levelAndPlan: null, roleIds: [role] });
  });
});
