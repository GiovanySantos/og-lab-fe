/** The Academia's own paths (the Academia's shared contract, 2026-12-31, section 6). */
export const academiaPaths = {
  home: '/academia',
  manage: '/gestao/academia',
  course: (courseId: string) => `/academia/cursos/${encodeURIComponent(courseId)}`,
  lesson: (lessonId: string) => `/academia/aulas/${encodeURIComponent(lessonId)}`,
  room: (classId: string) => `/academia/ao-vivo/${encodeURIComponent(classId)}`,
} as const;

/** The route patterns of the screens the other Academia pull requests build. */
export const academiaRoutePatterns = {
  course: 'academia/cursos/:courseId',
  lesson: 'academia/aulas/:lessonId',
  room: 'academia/ao-vivo/:classId',
  manage: 'gestao/academia',
} as const;
