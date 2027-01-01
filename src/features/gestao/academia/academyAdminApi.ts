import { useQuery } from '@tanstack/react-query';

import { requestJson } from '../../../lib/http';
import {
  type AdminCourse,
  type AdminTrack,
  type CourseAudience,
  type Progression,
  type VideoLimits,
  type VideoRequest,
  parseAdminAcademyResponse,
  parseAdminCourseResponse,
  parseAdminTrackResponse,
  parseVideoLimitsResponse,
  parseVideoRequestResponse,
} from '../../academia/api/recordedCoursesContract';
import { parseNoContent } from '../api/adminContract';

const root = '/admin/academy';
const segment = (id: string) => encodeURIComponent(id);

/** The recorded courses' management routes (`contracts/academy/v1/`, «Routes»), on the app's own origin. */
export const academyAdminPaths = {
  overview: root,
  tracks: `${root}/tracks`,
  track: (id: string) => `${root}/tracks/${segment(id)}`,
  courses: `${root}/courses`,
  course: (id: string) => `${root}/courses/${segment(id)}`,
  module: (id: string) => `${root}/modules/${segment(id)}`,
  lesson: (id: string) => `${root}/lessons/${segment(id)}`,
  request: (id: string) => `${root}/video-requests/${segment(id)}`,
  limits: `${root}/video-limits`,
} as const;

/** Under `['admin']`, so a staff write that invalidates every staff read reaches these too. */
export const academyAdminKeys = {
  all: ['admin', 'academy'] as const,
  overview: () => ['admin', 'academy', 'overview'] as const,
  course: (id: string) => ['admin', 'academy', 'course', id] as const,
};

/** `GET /admin/academy`: space, limits, requests, tracks, loose courses, teachers and support texts. */
export function useAcademyOverview() {
  return useQuery({
    queryKey: academyAdminKeys.overview(),
    queryFn: ({ signal }) => requestJson('GET', academyAdminPaths.overview, { parse: parseAdminAcademyResponse, signal }),
  });
}

/** `GET /admin/academy/courses/{id}`: one course with its modules and lessons. */
export function useAdminCourse(id: string) {
  return useQuery({
    queryKey: academyAdminKeys.course(id),
    queryFn: ({ signal }) => requestJson('GET', academyAdminPaths.course(id), { parse: parseAdminCourseResponse, signal }),
  });
}

/** Writes are never cancelled from the screen: once sent, their answer always lands. */
function writeSignal(): AbortSignal {
  return new AbortController().signal;
}

export interface TrackFields {
  readonly title: string;
  readonly description: string;
  readonly levelId: string | null;
}

export interface TrackChange extends TrackFields {
  readonly position: number;
  readonly expectedVersion: number;
}

export interface NewCourse {
  readonly trackId: string | null;
  readonly title: string;
  readonly description: string;
}

export interface CourseChange {
  readonly trackId: string | null;
  readonly position: number | null;
  readonly title: string;
  readonly description: string;
  readonly teacherId: string | null;
  readonly progression: Progression;
  readonly supportTextId: string | null;
  readonly audience: CourseAudience | null;
  readonly expectedVersion: number;
}

export interface ModuleChange {
  readonly title: string;
  readonly position: number;
  readonly expectedVersion: number;
}

export interface LessonChange {
  readonly moduleId: string;
  readonly position: number;
  readonly title: string;
  readonly summary: string;
  readonly supportTextId: string | null;
  readonly expectedVersion: number;
}

const post = <T>(path: string, parse: (data: unknown) => T, body: unknown = {}) =>
  requestJson('POST', path, { body, parse, signal: writeSignal() });
const patch = <T>(path: string, parse: (data: unknown) => T, body: unknown) =>
  requestJson('PATCH', path, { body, parse, signal: writeSignal() });
const remove = <T>(path: string, parse: (data: unknown) => T) => requestJson('DELETE', path, { parse, signal: writeSignal() });

export const academyAdminApi = {
  createTrack: (fields: TrackFields): Promise<AdminTrack> => post(academyAdminPaths.tracks, parseAdminTrackResponse, fields),
  updateTrack: (id: string, change: TrackChange): Promise<AdminTrack> => patch(academyAdminPaths.track(id), parseAdminTrackResponse, change),
  deleteTrack: (id: string): Promise<null> => remove(academyAdminPaths.track(id), parseNoContent),
  publishTrack: (id: string, publish: boolean): Promise<AdminTrack> =>
    post(`${academyAdminPaths.track(id)}/${publish ? 'publish' : 'unpublish'}`, parseAdminTrackResponse),

  createCourse: (course: NewCourse): Promise<AdminCourse> => post(academyAdminPaths.courses, parseAdminCourseResponse, course),
  updateCourse: (id: string, change: CourseChange): Promise<AdminCourse> =>
    patch(academyAdminPaths.course(id), parseAdminCourseResponse, change),
  deleteCourse: (id: string): Promise<null> => remove(academyAdminPaths.course(id), parseNoContent),
  publishCourse: (id: string, publish: boolean): Promise<AdminCourse> =>
    post(`${academyAdminPaths.course(id)}/${publish ? 'publish' : 'unpublish'}`, parseAdminCourseResponse),
  /** The image's own bytes, with its own type; og-lab-be strips its metadata before storing it. */
  uploadCover: (id: string, image: Blob): Promise<AdminCourse> =>
    requestJson('PUT', `${academyAdminPaths.course(id)}/cover`, { body: image, parse: parseAdminCourseResponse, signal: writeSignal() }),

  addModule: (courseId: string, title: string): Promise<AdminCourse> =>
    post(`${academyAdminPaths.course(courseId)}/modules`, parseAdminCourseResponse, { title }),
  updateModule: (id: string, change: ModuleChange): Promise<AdminCourse> =>
    patch(academyAdminPaths.module(id), parseAdminCourseResponse, change),
  deleteModule: (id: string): Promise<AdminCourse> => remove(academyAdminPaths.module(id), parseAdminCourseResponse),

  addLesson: (moduleId: string, title: string): Promise<AdminCourse> =>
    post(`${academyAdminPaths.module(moduleId)}/lessons`, parseAdminCourseResponse, { title, summary: '', supportTextId: null }),
  updateLesson: (id: string, change: LessonChange): Promise<AdminCourse> =>
    patch(academyAdminPaths.lesson(id), parseAdminCourseResponse, change),
  deleteLesson: (id: string): Promise<AdminCourse> => remove(academyAdminPaths.lesson(id), parseAdminCourseResponse),

  approveRequest: (id: string): Promise<VideoRequest> => post(`${academyAdminPaths.request(id)}/approve`, parseVideoRequestResponse),
  refuseRequest: (id: string, reason: string | null): Promise<VideoRequest> =>
    post(`${academyAdminPaths.request(id)}/refuse`, parseVideoRequestResponse, { reason }),

  setLimits: (limits: VideoLimits): Promise<VideoLimits> =>
    requestJson('PUT', academyAdminPaths.limits, { body: limits, parse: parseVideoLimitsResponse, signal: writeSignal() }),
};
