/** The Academia OG's own pages; never under `/academy`, which the proxy sends to og-lab-be. */
export const academiaPath = '/academia';

export function coursePagePath(courseId: string): string {
  return `${academiaPath}/cursos/${encodeURIComponent(courseId)}`;
}

export function lessonPagePath(courseId: string, lessonId: string): string {
  return `${coursePagePath(courseId)}/aulas/${encodeURIComponent(lessonId)}`;
}

/** «Agenda de aulas», only for who may schedule live classes. */
export const schedulePagePath = `${academiaPath}/agenda`;

export function scheduledClassPath(classId: string): string {
  return `${schedulePagePath}/${encodeURIComponent(classId)}`;
}

/** Where a class's own teacher opens its room. */
export function classRoomPath(classId: string): string {
  return `${scheduledClassPath(classId)}/sala`;
}
