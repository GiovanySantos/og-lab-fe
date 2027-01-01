import { type QueryClient, useQuery } from '@tanstack/react-query';

import { getJson, requestJson } from '../../../../lib/http';
import { academyKeys } from '../../api/academyQueries';
import {
  type LessonProgress,
  parseCourseDetailResponse,
  parseLessonProgressResponse,
  parseLessonResponse,
} from '../../api/recordedCoursesContract';

/** The member's routes of the recorded courses (`contracts/academy/v1/`, «Routes»). */
export const learningPaths = {
  course: (courseId: string) => `/academy/courses/${encodeURIComponent(courseId)}`,
  lesson: (lessonId: string) => `/academy/lessons/${encodeURIComponent(lessonId)}`,
  progress: (lessonId: string) => `/academy/lessons/${encodeURIComponent(lessonId)}/progress`,
  complete: (lessonId: string) => `/academy/lessons/${encodeURIComponent(lessonId)}/complete`,
} as const;

/** The `error` texts the screens tell apart (`not-found.json`, `lesson-locked.json`). */
export const learningErrors = {
  notFound: 'Not found.',
  lessonLocked: 'The lesson is locked.',
} as const;

/** Under `academy`, so a completion reads the entrance's tracks again with the course and the lesson. */
export const learningKeys = {
  course: (courseId: string) => [...academyKeys.all, 'course', courseId] as const,
  lesson: (lessonId: string) => [...academyKeys.all, 'lesson', lessonId] as const,
};

export function useCourse(courseId: string) {
  return useQuery({
    queryKey: learningKeys.course(courseId),
    queryFn: ({ signal }) => getJson(learningPaths.course(courseId), parseCourseDetailResponse, signal),
  });
}

export function useLesson(lessonId: string) {
  return useQuery({
    queryKey: learningKeys.lesson(lessonId),
    queryFn: ({ signal }) => getJson(learningPaths.lesson(lessonId), parseLessonResponse, signal),
    // The playback cookie comes with this answer: a refetch on focus would only renew it.
    refetchOnWindowFocus: false,
  });
}

/** Writes are never cancelled from the screen: once sent, their answer always lands. */
function writeSignal(): AbortSignal {
  return new AbortController().signal;
}

export const learningApi = {
  /** Reading 10: the resume point, every 15 s of playback, on pause and at the end. */
  reportProgress: (lessonId: string, positionSeconds: number): Promise<LessonProgress> =>
    requestJson('PUT', learningPaths.progress(lessonId), {
      body: { positionSeconds },
      parse: parseLessonProgressResponse,
      signal: writeSignal(),
    }),
  /** Reading 11: «Concluir aula», whatever was watched. */
  complete: (lessonId: string): Promise<LessonProgress> =>
    requestJson('POST', learningPaths.complete(lessonId), { parse: parseLessonProgressResponse, signal: writeSignal() }),
};

/** After a completion: the course, the lesson and the entrance's tracks and «Continuar» are read again. */
export function refreshAcademy(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: academyKeys.all });
}
