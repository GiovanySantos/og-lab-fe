import { academiaPaths } from '../../academia/academiaPaths';
import type {
  AdminCourseSummary,
  AdminLesson,
  AdminTrack,
  AdminVideoSpace,
  VideoRequest,
} from '../../academia/api/recordedCoursesContract';
import { formatGigabytes } from '../home/mediaSpaceText';

/*
 * The words of «Gestão › Academia»: sizes in decimal units, as the video ceiling counts them
 * (6 GB in prod), lengths as «15 min» or «4h05», and each row's line.
 */

const bytesPerMegabyte = 1_000_000;
const gigabyteNumber = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

/**
 * Bytes per second of a 720p lesson when nothing is stored yet to measure it: about 150 MB for
 * 15 minutes, what the conversion to 720p H.264 gives.
 */
const fallbackBytesPerSecond = 150 * bytesPerMegabyte / (15 * 60);

/** «15 min», «1h05»: minutes up to an hour, hours and minutes from there. */
export function formatDuration(seconds: number): string {
  const minutes = Math.round(seconds / 60);

  if (minutes < 60) {
    return `${String(Math.max(1, minutes))} min`;
  }
  return `${String(Math.floor(minutes / 60))}h${String(minutes % 60).padStart(2, '0')}`;
}

/** «~150 MB», or «~1,2 GB» from a thousand megabytes. */
export function formatApproxSize(bytes: number): string {
  const megabytes = Math.round(bytes / bytesPerMegabyte);
  return megabytes < 1000 ? `~${String(megabytes)} MB` : `~${formatGigabytes(bytes)}`;
}

/** «2,4 de 6 GB · 4h05 de aula», after «Vídeo gravado:» */
export function videoSpaceLine(space: AdminVideoSpace): string {
  const stored = space.storedSeconds === 0 ? 'nenhuma aula ainda' : `${formatDuration(space.storedSeconds)} de aula`;
  return `${gigabyteNumber.format(space.usedBytes / 1_000_000_000)} de ${formatGigabytes(space.ceilingBytes)} · ${stored}`;
}

/** The share of the ceiling in use, rounded down and at most 100. */
export function videoSpacePercent(space: AdminVideoSpace): number {
  return Math.min(100, Math.floor((space.usedBytes / space.ceilingBytes) * 100));
}

/** What the stored videos weigh per second, the fallback when none is stored. */
function bytesPerSecond(space: AdminVideoSpace): number {
  return space.storedSeconds > 0 && space.usedBytes > 0 ? space.usedBytes / space.storedSeconds : fallbackBytesPerSecond;
}

function approvingWhat(count: number): string {
  if (count === 1) {
    return 'Aprovando este pedido';
  }
  return count === 2 ? 'Aprovando os dois' : `Aprovando os ${String(count)}`;
}

/**
 * «Aprovando os dois, sobram 3,2 GB para vídeo (~5h30 de aula).»: the space left once every
 * pending request is approved and sent, and how many hours of lessons it still holds, at the rate
 * of what is stored. An approved request not yet reserved counts too; a reserved one is already
 * in `usedBytes`. `null` with no pending request.
 */
export function approvalForecast(space: AdminVideoSpace, requests: readonly VideoRequest[]): string | null {
  const pending = requests.filter((request) => request.status === 'pending');

  if (pending.length === 0) {
    return null;
  }

  const waiting = requests.filter((request) => request.status === 'approved' && request.videoId === null);
  const asked = [...pending, ...waiting].reduce((sum, request) => sum + request.sizeBytes, 0);
  const left = space.ceilingBytes - space.usedBytes - asked;

  if (left < 0) {
    return `${approvingWhat(pending.length)}, o espaço de vídeo passaria do limite em ${formatGigabytes(-left)}.`;
  }
  return `${approvingWhat(pending.length)}, sobram ${formatGigabytes(left)} para vídeo (~${formatDuration(left / bytesPerSecond(space))} de aula).`;
}

/** «3.4 Manejo de pragas» */
export function requestTitle(request: VideoRequest): string {
  return `${request.lessonNumber} ${request.title}`;
}

/** «@prof_ana · Técnicas de Cultivo · 15 min · ~150 MB» */
export function requestLine(request: VideoRequest): string {
  return `@${request.teacher.nickname} · ${request.courseTitle} · ${formatDuration(request.durationSeconds)} · ${formatApproxSize(request.sizeBytes)}`;
}

function count(value: number, one: string, many: string): string {
  return `${String(value)} ${value === 1 ? one : many}`;
}

/** «Novato · Guia do Cultivador», «Livre · Cursos avulsos» */
export function trackTitle(track: AdminTrack): string {
  return `${track.levelName ?? 'Livre'} · ${track.title}`;
}

/** «5 cursos · 21 aulas · publicada», «4 cursos · rascunho, 6 de 18 aulas com vídeo» */
export function trackLine(track: AdminTrack): string {
  const lessons = track.courses.reduce((sum, course) => sum + course.lessons, 0);
  const withVideo = track.courses.reduce((sum, course) => sum + course.lessonsWithVideo, 0);
  const courses = count(track.courses.length, 'curso', 'cursos');

  if (track.status === 'published') {
    return `${courses} · ${count(lessons, 'aula', 'aulas')} · publicada`;
  }
  return `${courses} · rascunho, ${String(withVideo)} de ${count(lessons, 'aula', 'aulas')} com vídeo`;
}

/** «@prof_ana · 6 aulas, 5 com vídeo · publicado», «Sem professor · nenhuma aula · rascunho» */
export function courseLine(course: AdminCourseSummary): string {
  const teacher = course.teacher === null ? 'Sem professor' : `@${course.teacher.nickname}`;
  const lessons = course.lessons === 0 ? 'nenhuma aula' : `${count(course.lessons, 'aula', 'aulas')}, ${String(course.lessonsWithVideo)} com vídeo`;
  return `${teacher} · ${lessons} · ${course.status === 'published' ? 'publicado' : 'rascunho'}`;
}

/** The teachers' flow that requests and sends a lesson's video (other thread of the Academia). */
export const teacherUploadPath = academiaPaths.enviar;

/** «14 min · vídeo pronto», «sem vídeo», «vídeo enviando»… and «oculta» while members cannot see it. */
export function lessonVideoText(lesson: AdminLesson): string {
  const video =
    lesson.videoState === null
      ? 'sem vídeo'
      : lesson.videoState === 'ready'
        ? `${formatDuration(lesson.durationSeconds ?? 0)} · vídeo pronto`
        : lesson.videoState === 'failed'
          ? 'vídeo recusado na verificação'
          : lesson.videoState === 'checking'
            ? 'vídeo em verificação'
            : 'vídeo enviando';
  return lesson.visible ? video : `${video} · oculta para os alunos`;
}

