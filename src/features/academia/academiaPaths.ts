/** The Academia's own paths (the Academia's shared contract, 2026-12-31, section 6). */
export const academiaPaths = {
  home: '/academia',
  manage: '/gestao/academia',
  course: (courseId: string) => `/academia/cursos/${encodeURIComponent(courseId)}`,
  lesson: (lessonId: string) => `/academia/aulas/${encodeURIComponent(lessonId)}`,
  /** «Enviar aula», the Mestre's video requests and uploads. */
  enviar: '/academia/enviar',
  room: (classId: string) => `/academia/ao-vivo/${encodeURIComponent(classId)}`,
} as const;

/** The route patterns of the Academia's screens beyond the entrance. */
export const academiaRoutePatterns = {
  course: 'academia/cursos/:courseId',
  lesson: 'academia/aulas/:lessonId',
  enviar: 'academia/enviar',
  room: 'academia/ao-vivo/:classId',
  manage: 'gestao/academia',
} as const;
