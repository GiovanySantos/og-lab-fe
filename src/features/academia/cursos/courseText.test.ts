import { describe, expect, it } from 'vitest';

import progressCompleted from '../../../../contracts/academy/v1/progress.completed.json';
import progressCourseCompleted from '../../../../contracts/academy/v1/progress.course-completed.json';
import progressDefault from '../../../../contracts/academy/v1/progress.default.json';
import type { LessonRow } from '../api/recordedCoursesContract';
import {
  audienceLabel,
  completionNotice,
  formatCourseLength,
  formatMinutes,
  isStarted,
  lessonNote,
  lessonStateText,
  lessonsLabel,
  lockedNote,
  progressLabel,
  trackCaption,
} from './courseText';

const row: LessonRow = {
  id: '2f8a1c40-6d2e-4f3a-9b04-7c8d9e0f1a03',
  number: '3.3',
  title: 'Treinamento de plantas',
  durationSeconds: 1084,
  positionSeconds: 0,
  completed: false,
  locked: false,
};

describe('course text', () => {
  it('writes lengths in minutes and hours', () => {
    expect(formatMinutes(842)).toBe('14 min');
    expect(formatMinutes(10)).toBe('1 min');
    expect(formatCourseLength(4620)).toBe('1h17');
    expect(formatCourseLength(7200)).toBe('2h');
    expect(formatCourseLength(3900)).toBe('1h05');
    expect(formatCourseLength(2010)).toBe('34 min');
    expect(lessonsLabel(1)).toBe('1 aula');
    expect(lessonsLabel(5)).toBe('5 aulas');
  });

  it('names the audience, the track and the progress', () => {
    expect(audienceLabel(null)).toBeNull();
    expect(audienceLabel({ levelName: null, planName: null })).toBeNull();
    expect(audienceLabel({ levelName: 'Novato', planName: 'Básico' })).toBe('Para Novato, plano Básico');
    expect(audienceLabel({ levelName: 'Novato', planName: null })).toBe('Para Novato');
    expect(audienceLabel({ levelName: null, planName: 'Básico' })).toBe('Para o plano Básico');

    const track = { id: '7d1e4a20-3b5c-4d6e-8f70-1a2b3c4d5e01', title: 'Guia do Cultivador', levelName: 'Novato' };
    expect(trackCaption({ track: null, positionInTrack: null })).toBeNull();
    expect(trackCaption({ track, positionInTrack: { position: 3, courses: 5 } })).toBe('Trilha Novato · curso 3 de 5');
    expect(trackCaption({ track: { ...track, title: 'Cursos avulsos', levelName: null }, positionInTrack: null })).toBe('Cursos avulsos');
    expect(progressLabel({ completedLessons: 2, lessons: 5, percent: 40 })).toBe('40% · 2 de 5 aulas');
  });

  it('says why a module is closed', () => {
    expect(lockedNote('previousModule', 3, null)).toBe('Abre ao concluir o Módulo 2');
    expect(lockedNote('previousModule', 1, null)).toBe('Bloqueada');
    expect(lockedNote('level', 1, 'Cultivador')).toBe('Abre no nível Cultivador');
    expect(lockedNote('level', 1, null)).toBe('Abre num nível acima');
  });

  it('describes a lesson row', () => {
    const started = { ...row, positionSeconds: 432 };

    expect(isStarted(started)).toBe(true);
    expect(lessonNote(started)).toBe('7 de 18 min');
    expect(lessonNote(row)).toBe('18 min');
    expect(lessonStateText({ ...row, locked: true }, false)).toBe(', bloqueada');
    expect(lessonStateText({ ...row, completed: true }, true)).toBe(', concluída');
    expect(lessonStateText(started, true)).toBe(', aula atual');
    expect(lessonStateText(started, false)).toBe(', em andamento');
    expect(lessonStateText(row, false)).toBe('');
  });

  it('tells what a completion gave', () => {
    expect(completionNotice(progressCourseCompleted.body, false)).toBe('Curso concluído! +17 XP');
    expect(completionNotice(progressCompleted.body, true)).toBe('Aula concluída. +2 XP');
    expect(completionNotice(progressDefault.body, true)).toBe('Aula concluída.');
    expect(completionNotice(progressDefault.body, false)).toBeNull();
  });
});
