import type {
  CourseDetail,
  LessonProgress,
  LessonRow,
  LockedReason,
} from '../api/recordedCoursesContract';

/** A lesson's length in whole minutes, never under one: «14 min». */
export function formatMinutes(seconds: number): string {
  return `${String(Math.max(1, Math.round(seconds / 60)))} min`;
}

/** A course's length: «1h17», «2h», or «45 min» under an hour. */
export function formatCourseLength(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));

  if (minutes < 60) {
    return `${String(minutes)} min`;
  }
  const rest = minutes % 60;
  return `${String(Math.floor(minutes / 60))}h${rest === 0 ? '' : String(rest).padStart(2, '0')}`;
}

export function lessonsLabel(count: number): string {
  return count === 1 ? '1 aula' : `${String(count)} aulas`;
}

/** «Para Novato, plano Básico», «Para Novato», «Para o plano Básico», or nothing for every member. */
export function audienceLabel(audience: CourseDetail['audience']): string | null {
  if (audience === null || (audience.levelName === null && audience.planName === null)) {
    return null;
  }
  if (audience.levelName === null) {
    return `Para o plano ${audience.planName ?? ''}`;
  }
  return audience.planName === null ? `Para ${audience.levelName}` : `Para ${audience.levelName}, plano ${audience.planName}`;
}

/** The line on the cover: «Trilha Novato · curso 3 de 5», the track's title for a «Livre» one. */
export function trackCaption(course: Pick<CourseDetail, 'track' | 'positionInTrack'>): string | null {
  if (course.track === null) {
    return null;
  }
  const name = course.track.levelName === null ? course.track.title : `Trilha ${course.track.levelName}`;
  return course.positionInTrack === null
    ? name
    : `${name} · curso ${String(course.positionInTrack.position)} de ${String(course.positionInTrack.courses)}`;
}

/** Why a module is closed, on each of its lessons: «Abre ao concluir o Módulo 2». */
export function lockedNote(reason: LockedReason | null, moduleNumber: number, levelName: string | null): string {
  if (reason === 'level') {
    return levelName === null ? 'Abre num nível acima' : `Abre no nível ${levelName}`;
  }
  return moduleNumber > 1 ? `Abre ao concluir o Módulo ${String(moduleNumber - 1)}` : 'Bloqueada';
}

/** A started lesson not yet completed: where the reader stopped. */
export function isStarted(row: LessonRow): boolean {
  return !row.completed && !row.locked && row.positionSeconds > 0;
}

/** The note at a lesson row's end: its length, «7 de 18 min» once started. */
export function lessonNote(row: LessonRow): string {
  if (isStarted(row)) {
    return `${String(Math.floor(row.positionSeconds / 60))} de ${formatMinutes(row.durationSeconds)}`;
  }
  return formatMinutes(row.durationSeconds);
}

/** The lesson's state in words, for screen readers, after its title. */
export function lessonStateText(row: LessonRow, current: boolean): string {
  if (row.locked) {
    return ', bloqueada';
  }
  if (row.completed) {
    return ', concluída';
  }
  if (current) {
    return ', aula atual';
  }
  return isStarted(row) ? ', em andamento' : '';
}

/** «40% · 2 de 5 aulas». */
export function progressLabel(progress: CourseDetail['progress']): string {
  return `${String(progress.percent)}% · ${String(progress.completedLessons)} de ${lessonsLabel(progress.lessons)}`;
}

/** The toast after a write that completed something (readings 5, 6 and 11), or `null` when it gave nothing. */
export function completionNotice(result: LessonProgress, asked: boolean): string | null {
  if (result.xpGained === 17) {
    return 'Curso concluído! +17 XP';
  }
  if (result.xpGained === 2) {
    return 'Aula concluída. +2 XP';
  }
  return asked ? 'Aula concluída.' : null;
}
