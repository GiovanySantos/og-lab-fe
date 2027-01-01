/**
 * The recorded courses' screens (academia/contrato.md, section 6): a course at
 * `/academia/cursos/:courseId` and a lesson at `/academia/aulas/:lessonId`.
 */
export const courseRoutePath = 'academia/cursos/:courseId';
export const lessonRoutePath = 'academia/aulas/:lessonId';

export const cursosPaths = {
  academia: '/academia',
  course: (courseId: string) => `/academia/cursos/${encodeURIComponent(courseId)}`,
  lesson: (lessonId: string) => `/academia/aulas/${encodeURIComponent(lessonId)}`,
} as const;
