import { type QueryClient, useQuery } from '@tanstack/react-query';

import { getJson, requestJson } from '../../../lib/http';
import type { Stretch } from '../player/watchedStretches';
import {
  type CoursePage,
  type LessonProgress,
  type LiveClassesResponse,
  parseCourseBody,
  parseCoverBody,
  parseCoursesResponse,
  parseLiveClassesResponse,
  parsePlaybackBody,
  parseProgressBody,
} from './academyContract';

export const academyPaths = {
  courses: '/academy/courses',
  liveClasses: '/academy/live-classes',
} as const;

const course = (id: string) => `${academyPaths.courses}/${encodeURIComponent(id)}`;
const lesson = (id: string) => `/academy/lessons/${encodeURIComponent(id)}`;

/** The routes of one course and of one lesson (`contracts/academy/v1/`). */
export const coursePaths = {
  course,
  cover: (id: string) => `${course(id)}/cover`,
  playback: (id: string) => `${lesson(id)}/playback`,
  video: (id: string) => `${lesson(id)}/video`,
  progress: (id: string) => `${lesson(id)}/progress`,
  completion: (id: string) => `${lesson(id)}/completion`,
} as const;

const academyRootKey = ['academy'] as const;

export const academyKeys = {
  all: academyRootKey,
  courses: () => [...academyRootKey, 'courses'] as const,
  course: (id: string) => [...academyRootKey, 'course', id] as const,
  cover: (id: string, version: string) => [...academyRootKey, 'cover', id, version] as const,
  playback: (lessonId: string) => [...academyRootKey, 'playback', lessonId] as const,
  liveClasses: () => [...academyRootKey, 'live-classes'] as const,
};

const selectLiveClasses = (response: LiveClassesResponse) => response.liveClasses;

/** A cover's photo as an address an `<img>` takes; the CSP allows images from `data:`. */
export function coverAddress(jpegBase64: string): string {
  return `data:image/jpeg;base64,${jpegBase64}`;
}

export function useCourses() {
  return useQuery({
    queryKey: academyKeys.courses(),
    queryFn: ({ signal }) => getJson(academyPaths.courses, parseCoursesResponse, signal),
  });
}

export function useCourse(id: string) {
  return useQuery({
    queryKey: academyKeys.course(id),
    queryFn: ({ signal }) => getJson(coursePaths.course(id), parseCourseBody, signal),
  });
}

/** The cover's address, read once per version: a new photo has a new version. */
export function useCover(courseId: string, version: string | null) {
  return useQuery({
    queryKey: academyKeys.cover(courseId, version ?? ''),
    enabled: version !== null,
    staleTime: Infinity,
    queryFn: async ({ signal }) => coverAddress((await getJson(coursePaths.cover(courseId), parseCoverBody, signal)).jpegBase64),
  });
}

export function useLiveClasses() {
  return useQuery({
    queryKey: academyKeys.liveClasses(),
    queryFn: ({ signal }) => getJson(academyPaths.liveClasses, parseLiveClassesResponse, signal),
    select: selectLiveClasses,
  });
}

/** Writes are never cancelled from the screen: once sent, their answer always lands. */
function writeSignal(): AbortSignal {
  return new AbortController().signal;
}

export const lessonsApi = {
  /** Asks to watch: the answer sets the playback cookie and gives the video's address. */
  play: (id: string, signal: AbortSignal): Promise<string> =>
    requestJson('POST', coursePaths.playback(id), { parse: parsePlaybackBody, signal }),
  report: (id: string, positionSeconds: number, stretches: readonly Stretch[]): Promise<LessonProgress> =>
    requestJson('PUT', coursePaths.progress(id), {
      body: { positionSeconds, stretches },
      parse: parseProgressBody,
      signal: writeSignal(),
      // The last one goes out as the tab closes.
      keepalive: true,
    }),
  complete: (id: string, completed: boolean): Promise<LessonProgress> =>
    requestJson('PUT', coursePaths.completion(id), {
      body: { completed },
      parse: parseProgressBody,
      signal: writeSignal(),
    }),
};

/** `page` with one lesson's progress replaced, and the course's own numbers with it. */
export function withLessonProgress(page: CoursePage, lessonId: string, progress: LessonProgress): CoursePage {
  const lessons = page.lessons.map((item) => (item.id === lessonId ? { ...item, ...progress } : item));
  const completedLessonCount = lessons.filter((item) => item.completed).length;
  const percent = lessons.length === 0 ? 0 : Math.round((completedLessonCount / lessons.length) * 100);
  const allCompleted = lessons.length > 0 && completedLessonCount === lessons.length;
  const started = lessons.some((item) => item.completed || item.positionSeconds > 0);

  return {
    ...page,
    lessons,
    completedLessonCount,
    progress: {
      status: allCompleted ? 'completed' : started ? 'inProgress' : 'notStarted',
      percent: allCompleted ? 100 : Math.min(percent, 99),
    },
  };
}

/** The server's answer to a write goes into the open course; the list is read again when next shown. */
export function storeLessonProgress(
  queryClient: QueryClient,
  courseId: string,
  lessonId: string,
  progress: LessonProgress,
): void {
  queryClient.setQueryData<CoursePage>(academyKeys.course(courseId), (page) =>
    page === undefined ? page : withLessonProgress(page, lessonId, progress),
  );
  void queryClient.invalidateQueries({ queryKey: academyKeys.courses() });
}
