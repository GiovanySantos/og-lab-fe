import { describe, expect, it } from 'vitest';

import type { AdminLesson, AdminTrack, AdminVideoSpace, VideoRequest } from '../../academia/api/recordedCoursesContract';
import {
  approvalForecast,
  courseLine,
  formatApproxSize,
  formatDuration,
  lessonVideoText,
  trackLine,
  trackTitle,
  videoSpaceLine,
  videoSpacePercent,
} from './academyAdminText';

const space: AdminVideoSpace = { usedBytes: 2_400_000_000, ceilingBytes: 6_000_000_000, storedSeconds: 14_700, paused: false };

function request(overrides: Partial<VideoRequest>): VideoRequest {
  return {
    id: '8b4c3d60-1a5b-4c6d-9e27-0f1a2b3c4d01',
    teacher: { id: '0e5c8a11-2b3d-4c4e-9f5a-6b7c8d9e0a01', nickname: 'prof_ana' },
    courseId: '9c2f6b10-4e7a-4b8c-9d01-2e3f4a5b6c03',
    courseTitle: 'Técnicas de Cultivo',
    moduleId: '4b7e9a30-5c1d-4e2f-8a93-6b7c8d9e0f02',
    moduleTitle: 'Manejo',
    lessonNumber: '3.4',
    title: 'Manejo de pragas',
    summary: '',
    durationSeconds: 905,
    sizeBytes: 150_000_000,
    status: 'pending',
    reason: null,
    expiresAt: null,
    lessonId: null,
    videoId: null,
    videoState: null,
    createdAt: '2026-12-30T13:20:00.000Z',
    decidedAt: null,
    ...overrides,
  };
}

const lesson: AdminLesson = {
  id: '2f8a1c40-6d2e-4f3a-9b04-7c8d9e0f1a01',
  number: '3.1',
  title: 'Germinação',
  summary: '',
  durationSeconds: 842,
  teacher: null,
  supportText: null,
  videoState: 'ready',
  visible: true,
  version: 1,
};

describe('academyAdminText', () => {
  it('says lengths in minutes up to an hour, then hours and minutes', () => {
    expect(formatDuration(10)).toBe('1 min');
    expect(formatDuration(905)).toBe('15 min');
    expect(formatDuration(3600)).toBe('1h00');
    expect(formatDuration(14_700)).toBe('4h05');
  });

  it('says sizes in megabytes, and in gigabytes from a thousand', () => {
    expect(formatApproxSize(149_946_368)).toBe('~150 MB');
    expect(formatApproxSize(1_200_000_000)).toBe('~1,2 GB');
  });

  it('says the video space and its share', () => {
    expect(videoSpaceLine(space)).toBe('2,4 de 6 GB · 4h05 de aula');
    expect(videoSpaceLine({ ...space, usedBytes: 0, storedSeconds: 0 })).toBe('0 de 6 GB · nenhuma aula ainda');
    expect(videoSpacePercent(space)).toBe(40);
    expect(videoSpacePercent({ ...space, usedBytes: 7_000_000_000 })).toBe(100);
  });

  it('forecasts the space left once the pending requests are approved', () => {
    expect(approvalForecast(space, [])).toBeNull();
    expect(approvalForecast(space, [request({})])).toBe('Aprovando este pedido, sobram 3,5 GB para vídeo (~5h52 de aula).');
    expect(approvalForecast(space, [request({}), request({ id: 'b' })])).toMatch(/^Aprovando os dois, sobram 3,3 GB/);
    expect(approvalForecast(space, [request({}), request({}), request({ status: 'approved', videoId: null })])).toMatch(/^Aprovando os dois, sobram 3,2 GB/);
    expect(approvalForecast(space, [request({}), request({}), request({})])).toMatch(/^Aprovando os 3,/);
    expect(approvalForecast({ ...space, usedBytes: 0, storedSeconds: 0 }, [request({})])).toBe(
      'Aprovando este pedido, sobram 5,9 GB para vídeo (~9h45 de aula).',
    );
    expect(approvalForecast({ ...space, usedBytes: 5_950_000_000 }, [request({})])).toBe(
      'Aprovando este pedido, o espaço de vídeo passaria do limite em 0,1 GB.',
    );
  });

  it('names tracks and courses with their counts', () => {
    const course = { id: 'c', title: 'Polinização', status: 'draft', teacher: { nickname: 'mestre_leo' }, lessons: 1, lessonsWithVideo: 0 } as const;
    const track: AdminTrack = {
      id: 't',
      title: 'Genética',
      description: '',
      levelId: null,
      levelName: null,
      status: 'draft',
      version: 1,
      publishedAt: null,
      courses: [course],
    };
    expect(trackTitle(track)).toBe('Livre · Genética');
    expect(trackLine(track)).toBe('1 curso · rascunho, 0 de 1 aula com vídeo');
    expect(trackLine({ ...track, status: 'published' })).toBe('1 curso · 1 aula · publicada');
    expect(courseLine(course)).toBe('@mestre_leo · 1 aula, 0 com vídeo · rascunho');
  });

  it('says where a lesson video is', () => {
    expect(lessonVideoText(lesson)).toBe('14 min · vídeo pronto');
    expect(lessonVideoText({ ...lesson, videoState: 'uploading', visible: false })).toBe('vídeo enviando · oculta para os alunos');
    expect(lessonVideoText({ ...lesson, videoState: 'checking' })).toBe('vídeo em verificação');
    expect(lessonVideoText({ ...lesson, videoState: 'failed' })).toBe('vídeo recusado na verificação');
    expect(lessonVideoText({ ...lesson, videoState: 'ready', durationSeconds: null })).toBe('1 min · vídeo pronto');
  });
});
