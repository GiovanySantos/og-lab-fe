/** The Academia OG's own pages; never under `/academy`, which the proxy sends to og-lab-be. */
export const academiaPath = '/academia';

export function coursePagePath(courseId: string): string {
  return `${academiaPath}/cursos/${encodeURIComponent(courseId)}`;
}

export function lessonPagePath(courseId: string, lessonId: string): string {
  return `${coursePagePath(courseId)}/aulas/${encodeURIComponent(lessonId)}`;
}
