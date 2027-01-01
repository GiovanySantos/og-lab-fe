import { academiaPaths, academiaRoutePatterns } from '../academiaPaths';

/**
 * The recorded courses' screens (academia/contrato.md, section 6): a course at
 * `/academia/cursos/:courseId` and a lesson at `/academia/aulas/:lessonId`, named in the
 * Academia's own paths.
 */
export const courseRoutePath = academiaRoutePatterns.course;
export const lessonRoutePath = academiaRoutePatterns.lesson;

export const cursosPaths = {
  academia: academiaPaths.home,
  course: academiaPaths.course,
  lesson: academiaPaths.lesson,
} as const;
