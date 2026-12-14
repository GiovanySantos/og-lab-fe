import { type QueryClient, useQuery } from '@tanstack/react-query';

import { HttpError, isContractError, requestJson } from '../../../lib/http';
import { parseCoverBody } from '../../academia/api/academyContract';
import { academyKeys, coverAddress } from '../../academia/api/academyQueries';
import { adminFailureMessage, commonFailureMessages } from '../api/adminErrors';
import {
  type AdminCourse,
  type AdminCourses,
  type CheckedVideo,
  type CourseStatus,
  parseAdminCourseBody,
  parseAdminCourses,
  parseNoContent,
  parseVideoCheck,
} from './coursesContract';

const course = (id: string) => `/admin/courses/${encodeURIComponent(id)}`;

export const adminCoursePaths = {
  courses: '/admin/courses',
  course,
  cover: (id: string) => `${course(id)}/cover`,
  status: (id: string) => `${course(id)}/status`,
  lessons: (id: string) => `${course(id)}/lessons`,
  lessonOrder: (id: string) => `${course(id)}/lesson-order`,
  lesson: (id: string) => `/admin/lessons/${encodeURIComponent(id)}`,
  videoCheck: '/admin/lesson-videos/check',
} as const;

export const adminCourseKeys = {
  list: ['admin', 'courses'] as const,
  cover: (id: string, version: string) => ['admin', 'course-cover', id, version] as const,
};

/** Google is asked while the person waits, so a check may take longer than the app's other requests. */
const videoTimeoutMs = 20_000;

export function useAdminCourses() {
  return useQuery({
    queryKey: adminCourseKeys.list,
    queryFn: ({ signal }) => requestJson('GET', adminCoursePaths.courses, { parse: parseAdminCourses, signal }),
  });
}

/** The cover of any course, drafts too, as an address an `<img>` takes. */
export function useAdminCover(courseId: string, version: string | null) {
  return useQuery({
    queryKey: adminCourseKeys.cover(courseId, version ?? ''),
    enabled: version !== null,
    staleTime: Infinity,
    queryFn: async ({ signal }) =>
      coverAddress((await requestJson('GET', adminCoursePaths.cover(courseId), { parse: parseCoverBody, signal })).jpegBase64),
  });
}

/** Writes are never cancelled from the screen: once sent, their answer always lands. */
function writeSignal(): AbortSignal {
  return new AbortController().signal;
}

export interface CourseDraft {
  readonly title: string;
  readonly description: string;
  /** The new photo, `null` to leave the course without one, `undefined` to keep the one it has. */
  readonly coverJpegBase64: string | null | undefined;
}

export interface LessonDraft {
  readonly title: string;
  readonly videoUrl: string;
}

export const coursesApi = {
  create: ({ coverJpegBase64 = null, ...draft }: CourseDraft): Promise<AdminCourse> =>
    requestJson('POST', adminCoursePaths.courses, {
      body: { ...draft, coverJpegBase64 },
      parse: parseAdminCourseBody,
      signal: writeSignal(),
    }),
  update: (id: string, draft: CourseDraft): Promise<AdminCourse> =>
    // `undefined` leaves the key out of the JSON, which keeps the cover.
    requestJson('PATCH', course(id), { body: draft, parse: parseAdminCourseBody, signal: writeSignal() }),
  remove: (id: string): Promise<null> =>
    requestJson('DELETE', course(id), { parse: parseNoContent, signal: writeSignal() }),
  setStatus: (id: string, status: CourseStatus): Promise<AdminCourse> =>
    requestJson('PUT', adminCoursePaths.status(id), { body: { status }, parse: parseAdminCourseBody, signal: writeSignal() }),
  addLesson: (courseId: string, draft: LessonDraft): Promise<AdminCourse> =>
    requestJson('POST', adminCoursePaths.lessons(courseId), {
      body: draft,
      parse: parseAdminCourseBody,
      signal: writeSignal(),
      timeoutMs: videoTimeoutMs,
    }),
  updateLesson: (id: string, draft: LessonDraft): Promise<AdminCourse> =>
    requestJson('PATCH', adminCoursePaths.lesson(id), {
      body: draft,
      parse: parseAdminCourseBody,
      signal: writeSignal(),
      timeoutMs: videoTimeoutMs,
    }),
  removeLesson: (id: string): Promise<AdminCourse> =>
    requestJson('DELETE', adminCoursePaths.lesson(id), { parse: parseAdminCourseBody, signal: writeSignal() }),
  reorder: (courseId: string, lessonIds: readonly string[]): Promise<AdminCourse> =>
    requestJson('PUT', adminCoursePaths.lessonOrder(courseId), {
      body: { lessonIds },
      parse: parseAdminCourseBody,
      signal: writeSignal(),
    }),
  checkVideo: (videoUrl: string): Promise<CheckedVideo> =>
    requestJson('POST', adminCoursePaths.videoCheck, {
      body: { videoUrl },
      parse: parseVideoCheck,
      signal: writeSignal(),
      timeoutMs: videoTimeoutMs,
    }),
};

/** A course the server answered with takes its place in the list, or the end when it is new. */
export function storeAdminCourse(queryClient: QueryClient, saved: AdminCourse): void {
  queryClient.setQueryData<AdminCourses>(adminCourseKeys.list, (data) =>
    data === undefined
      ? data
      : {
          ...data,
          courses: data.courses.some((item) => item.id === saved.id)
            ? data.courses.map((item) => (item.id === saved.id ? saved : item))
            : [...data.courses, saved],
        },
  );
  // What members see of the courses changed with it.
  void queryClient.invalidateQueries({ queryKey: academyKeys.all });
}

export function dropAdminCourse(queryClient: QueryClient, id: string): void {
  queryClient.setQueryData<AdminCourses>(adminCourseKeys.list, (data) =>
    data === undefined ? data : { ...data, courses: data.courses.filter((item) => item.id !== id) },
  );
  void queryClient.invalidateQueries({ queryKey: academyKeys.all });
}

/**
 * The refusals of `contracts/academy/v1/` the screens tell apart, by status and exact `error`
 * string, each with its pt-BR text. `coursesContract.test.ts` pins them to the fixtures.
 */
export const courseRefusals = {
  notShared: {
    status: 422,
    error: 'The video file is not shared with OG Lab.',
    text: 'O OG Lab não consegue abrir este arquivo. No Drive, compartilhe com o endereço acima, como «Leitor», e verifique de novo.',
  },
  notPlayable: {
    status: 422,
    error: 'The video file is not an MP4 with H.264 and AAC.',
    text: 'Este arquivo não é um vídeo MP4 que todo navegador toca. Exporte o vídeo em MP4 (H.264 e AAC) e envie de novo ao Drive.',
  },
  notReady: {
    status: 422,
    error: 'Drive has not processed the video file yet.',
    text: 'O Google ainda está processando este vídeo. Tente de novo em alguns minutos.',
  },
  public: {
    status: 422,
    error: 'The video file is open to anyone with the link.',
    text: 'Qualquer pessoa com este link abre o vídeo fora do OG Lab. No Drive, mude o acesso geral para «Restrito» e verifique de novo.',
  },
  videoUnavailable: {
    status: 503,
    error: 'The video is temporarily unavailable.',
    text: 'O Google não respondeu agora. Tente de novo em instantes.',
  },
  coverInvalid: {
    status: 422,
    error: 'The cover is not a JPEG that can be cleaned.',
    text: 'Não foi possível usar esta foto. Escolha outra.',
  },
  courseEmpty: {
    status: 409,
    error: 'A published course needs at least one lesson.',
    text: 'Adicione uma aula antes de publicar.',
  },
  lastLesson: {
    status: 409,
    error: 'The last lesson of a published course cannot be deleted.',
    text: 'Esta é a única aula de um curso publicado. Volte o curso para rascunho antes de excluir.',
  },
  stale: {
    status: 409,
    error: 'The lessons changed since they were read.',
    text: 'As aulas mudaram enquanto você editava. Confira a ordem e tente de novo.',
  },
} as const;

const goneMessage = 'Este curso ou esta aula não existe mais. A lista foi atualizada.';
const { notShared, notPlayable, notReady, public: openToAll, videoUnavailable, coverInvalid, lastLesson } = courseRefusals;

/** Every text each dialog's request can fail with, whose room the dialog keeps (design-system.md, «Layout stability»). */
export const videoFailureMessages: readonly string[] = [
  ...[notShared, notPlayable, notReady, openToAll, videoUnavailable].map(({ text }) => text),
  ...commonFailureMessages,
];
export const lessonFailureMessages: readonly string[] = [goneMessage, ...videoFailureMessages];
export const courseFailureMessages: readonly string[] = [goneMessage, coverInvalid.text, ...commonFailureMessages];
export const deletionFailureMessages: readonly string[] = [goneMessage, lastLesson.text, ...commonFailureMessages];

/** The pt-BR text for a failed write on courses; the server's own text is never shown. */
export function courseFailureMessage(error: unknown): string {
  const refusal = Object.values(courseRefusals).find(({ status, error: text }) => isContractError(error, status, text));

  if (refusal !== undefined) {
    return refusal.text;
  }
  if (error instanceof HttpError && error.status === 404) {
    return goneMessage;
  }
  return adminFailureMessage(error);
}
