import { Outlet, type RouteObject } from 'react-router';

import { ToastProvider } from '../../../components/Toast';
import { courseRoutePath, lessonRoutePath } from './cursosPaths';

/**
 * The recorded courses' screens, each its own chunk, under one toast area, so «Curso concluído!»
 * survives «Concluir e ir para» the next lesson. Added to the Academia's routes.
 */
export const cursosRoute: RouteObject = {
  element: (
    <ToastProvider>
      <Outlet />
    </ToastProvider>
  ),
  children: [
    { path: courseRoutePath, lazy: async () => ({ Component: (await import('./CoursePage')).CoursePage }) },
    { path: lessonRoutePath, lazy: async () => ({ Component: (await import('./LessonPage')).LessonPage }) },
  ],
};
