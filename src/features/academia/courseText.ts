import type { Course, CoursePage, CourseProgressStatus, Lesson, LessonProgress } from './api/academyContract';
import { formatVideoTime } from './player/videoTime';

/** «1 aula», «8 aulas». */
export function lessonsText(count: number): string {
  return count === 1 ? '1 aula' : `${String(count)} aulas`;
}

/** «Concluída», «Parou em 12:30» or «Não iniciada». */
export function lessonStateText({ completed, positionSeconds }: LessonProgress): string {
  if (completed) {
    return 'Concluída';
  }
  return positionSeconds > 0 ? `Parou em ${formatVideoTime(positionSeconds)}` : 'Não iniciada';
}

export const courseStateText: Readonly<Record<CourseProgressStatus, string>> = {
  notStarted: 'Não iniciado',
  inProgress: 'Em andamento',
  completed: 'Concluído',
};

export const courseActionText: Readonly<Record<CourseProgressStatus, string>> = {
  notStarted: 'Começar curso',
  inProgress: 'Continuar curso',
  completed: 'Rever curso',
};

/** «4 de 8 aulas · 50%». */
export function courseProgressText({ completedLessonCount, lessonCount, progress }: Course): string {
  return `${String(completedLessonCount)} de ${lessonsText(lessonCount)} · ${String(progress.percent)}%`;
}

/** Where the course goes on: a lesson left halfway, else the first not completed, else the first. */
export function nextLesson({ lessons }: CoursePage): Lesson | undefined {
  return (
    lessons.find((lesson) => !lesson.completed && lesson.positionSeconds > 0) ??
    lessons.find((lesson) => !lesson.completed) ??
    lessons[0]
  );
}
