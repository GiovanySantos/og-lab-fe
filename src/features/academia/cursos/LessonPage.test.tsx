import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { type MockInstance, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import lessonDefault from '../../../../contracts/academy/v1/lesson.default.json';
import unavailable from '../../../../contracts/academy/v1/unavailable.json';
import { academyLearningHandlers } from '../../../mocks/academyLearningHandlers';
import { errorToastText } from '../../../test/errorToast';
import { renderAcademiaRoute } from '../../../test/renderRoute';
import { server } from '../../../test/server';
import { cursosPaths } from './cursosPaths';

const lesson = lessonDefault.body.lesson;
const lessonIds = {
  done: '2f8a1c40-6d2e-4f3a-9b04-7c8d9e0f1a01',
  pests: '2f8a1c40-6d2e-4f3a-9b04-7c8d9e0f1a04',
  pruning: '2f8a1c40-6d2e-4f3a-9b04-7c8d9e0f1a05',
  lastOfFree: '2f8a1c40-6d2e-4f3a-9b04-7c8d9e0f1a22',
};

function video(): HTMLVideoElement {
  const element = document.querySelector('video');
  if (element === null) {
    throw new Error('no video');
  }
  return element;
}

function setVideo(element: HTMLVideoElement, values: { readonly currentTime?: number; readonly duration?: number }) {
  for (const [name, value] of Object.entries(values)) {
    Object.defineProperty(element, name, { value, writable: true, configurable: true });
  }
}

describe('LessonPage', () => {
  let play: MockInstance<() => Promise<void>>;
  let load: MockInstance<() => void>;

  beforeEach(() => {
    play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    load = vi.spyOn(HTMLMediaElement.prototype, 'load').mockReturnValue(undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows the lesson, its video waiting behind a play button, and its module', async () => {
    renderAcademiaRoute(cursosPaths.lesson(lesson.id));

    expect(await screen.findByRole('heading', { level: 1, name: '3.3 Treinamento de plantas' })).toHaveFocus();
    expect(screen.getByText('Técnicas de Cultivo · Módulo 2 · com @prof_ana · 18 min')).toBeInTheDocument();
    expect(screen.getByText(lesson.summary)).toBeInTheDocument();

    const player = video();
    expect(player).toHaveAttribute('src', lesson.videoUrl);
    expect(player).toHaveAttribute('controlslist', 'nodownload');
    expect(player).toHaveAttribute('preload', 'none');
    expect(player).not.toHaveAttribute('controls');
    expect(screen.getByRole('button', { name: 'Assistir à aula' })).toBeInTheDocument();

    const aula = screen.getByRole('region', { name: 'Aula' });
    expect(within(aula).getByRole('link', { name: 'Técnicas de Cultivo' })).toHaveAttribute('href', cursosPaths.course(lesson.course.id));
    expect(within(aula).getByRole('link', { name: 'Próxima: 3.4 Manejo de pragas' })).toHaveAttribute('href', cursosPaths.lesson(lessonIds.pests));
    expect(within(aula).getByRole('button', { name: 'Concluir e ir para 3.4' })).toBeInTheDocument();

    const side = screen.getByRole('region', { name: 'Módulo da aula' });
    const current = within(side).getByRole('link', { name: /3\.3 Treinamento de plantas, aula atual/ });
    expect(current).toHaveAttribute('aria-current', 'page');
    expect(within(current).getByText('Assistindo')).toBeInTheDocument();
    const next = within(side).getByRole('list', { name: 'Próximo módulo · Poda' });
    expect(within(next).queryByRole('link')).not.toBeInTheDocument();
    expect(within(next).getByRole('listitem')).toHaveTextContent('3.5 Poda e desfolha, bloqueada');
    expect(within(side).getByRole('link', { name: /Treinamento de plantas Texto na Biblioteca/ })).toHaveAttribute(
      'href',
      `/biblioteca/${lesson.supportText.id}`,
    );
    expect(within(side).getByText('Curso: 40% · 2 de 5 aulas')).toBeInTheDocument();
  });

  it('plays from where the person stopped, then hands over to the browser controls', async () => {
    renderAcademiaRoute(cursosPaths.lesson(lesson.id));
    await userEvent.click(await screen.findByRole('button', { name: 'Assistir à aula' }));

    expect(play).toHaveBeenCalledOnce();
    expect(screen.getByText('Carregando o vídeo…')).toBeInTheDocument();

    const player = video();
    setVideo(player, { duration: 1084, currentTime: 0 });
    fireEvent.loadedMetadata(player);
    expect(player.currentTime).toBe(lesson.positionSeconds);

    fireEvent.loadedData(player);
    expect(player).toHaveAttribute('controls');
    expect(screen.queryByRole('button', { name: 'Assistir à aula' })).not.toBeInTheDocument();
    fireEvent.contextMenu(player);
  });

  it('starts over near the end, reading the length from the lesson while the video has none', async () => {
    server.use(
      http.get('/academy/lessons/:id', () =>
        HttpResponse.json({ lesson: { ...lesson, positionSeconds: 1082 } }, { headers: { 'Cache-Control': 'no-store' } }),
      ),
    );
    renderAcademiaRoute(cursosPaths.lesson(lesson.id));
    await screen.findByRole('heading', { level: 1, name: '3.3 Treinamento de plantas' });

    const player = video();
    setVideo(player, { duration: Number.NaN, currentTime: 0 });
    fireEvent.loadedMetadata(player);

    expect(player.currentTime).toBe(0);
  });

  it('says when the video fails, and tries again', async () => {
    renderAcademiaRoute(cursosPaths.lesson(lesson.id));
    await userEvent.click(await screen.findByRole('button', { name: 'Assistir à aula' }));
    fireEvent.error(video());

    expect(screen.getByText('Não foi possível carregar o vídeo. Tente de novo.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Tentar carregar o vídeo de novo' }));
    expect(load).toHaveBeenCalledOnce();
    expect(play).toHaveBeenCalledTimes(2);
  });

  it('lets the play button be pressed again when the browser refuses to play', async () => {
    play.mockRejectedValue(new Error('NotAllowedError'));
    renderAcademiaRoute(cursosPaths.lesson(lesson.id));
    await userEvent.click(await screen.findByRole('button', { name: 'Assistir à aula' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Assistir à aula' })).toBeEnabled();
    });
    expect(screen.queryByText('Carregando o vídeo…')).not.toBeInTheDocument();
  });

  it('reports the position on pause and tells when watching completed the lesson', async () => {
    const reports: unknown[] = [];
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'PUT') {
        void request.clone().json().then((body: unknown) => reports.push(body));
      }
    });
    renderAcademiaRoute(cursosPaths.lesson(lesson.id));
    await screen.findByRole('heading', { level: 1, name: '3.3 Treinamento de plantas' });

    const player = video();
    setVideo(player, { currentTime: 1000.4 });
    fireEvent.play(player);
    fireEvent.pause(player);

    expect(await screen.findByText('Aula concluída. +2 XP')).toBeInTheDocument();
    expect(reports).toEqual([{ positionSeconds: 1000 }]);
    expect(screen.getByText('Aula concluída')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Próxima: 3.4 Manejo de pragas' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Concluir/ })).not.toBeInTheDocument();
    server.events.removeAllListeners();
  });

  it('stays quiet when a report completes nothing', async () => {
    renderAcademiaRoute(cursosPaths.lesson(lesson.id));
    await screen.findByRole('heading', { level: 1, name: '3.3 Treinamento de plantas' });

    const player = video();
    setVideo(player, { currentTime: 450 });
    fireEvent.ended(player);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Concluir e ir para 3.4' })).toBeInTheDocument();
    });
    expect(screen.queryByText(/XP/)).not.toBeInTheDocument();
  });

  it('completes the lesson and goes on to the next one', async () => {
    renderAcademiaRoute(cursosPaths.lesson(lesson.id));
    await userEvent.click(await screen.findByRole('button', { name: 'Concluir e ir para 3.4' }));

    expect(await screen.findByRole('heading', { level: 1, name: '3.4 Manejo de pragas' })).toBeInTheDocument();
    expect(await screen.findByText('Aula concluída. +2 XP')).toBeInTheDocument();
  });

  it('completes in place when the next lesson stays closed', async () => {
    renderAcademiaRoute(cursosPaths.lesson(lessonIds.pests));

    expect(await screen.findByRole('heading', { level: 1, name: '3.4 Manejo de pragas' })).toBeInTheDocument();
    expect(screen.getByText('Técnicas de Cultivo · Módulo 2 · com @prof_ana · 15 min')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Próxima/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Concluir aula' }));

    expect(await screen.findByText('Aula concluída. +2 XP')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: '3.4 Manejo de pragas' })).toBeInTheDocument();
  });

  it('tells when the last lesson completes the course', async () => {
    renderAcademiaRoute(cursosPaths.lesson(lessonIds.lastOfFree));

    expect(await screen.findByRole('heading', { level: 1, name: '1.3 Sinais de excesso' })).toBeInTheDocument();
    expect(screen.getByText('Regar sem errar · Módulo 1 · 11 min')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Concluir aula' }));

    expect(await screen.findByText('Curso concluído! +17 XP')).toBeInTheDocument();
  });

  it('says so when the completion fails, and lets it be tried again', async () => {
    server.use(http.post('/academy/lessons/:id/complete', () => HttpResponse.json(unavailable.body, { status: 503 })));
    renderAcademiaRoute(cursosPaths.lesson(lesson.id));
    const button = await screen.findByRole('button', { name: 'Concluir e ir para 3.4' });
    await userEvent.click(button);

    await waitFor(() => {
      expect(errorToastText()).toBe('Não foi possível concluir. O servidor falhou. Tente de novo em alguns segundos.');
    });
    expect(screen.getByRole('button', { name: 'Concluir e ir para 3.4' })).toHaveAttribute('aria-disabled', 'false');
  });

  it('ignores a second press while the completion runs', async () => {
    let answer: (() => void) | undefined;
    server.use(
      http.post('/academy/lessons/:id/complete', async () => {
        await new Promise<void>((resolve) => {
          answer = resolve;
        });
        return HttpResponse.json(unavailable.body, { status: 503 });
      }),
    );
    renderAcademiaRoute(cursosPaths.lesson(lesson.id));
    await userEvent.click(await screen.findByRole('button', { name: 'Concluir e ir para 3.4' }));
    const pending = screen.getByRole('button', { name: 'Concluindo…' });

    expect(pending).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(pending);
    answer?.();
    expect(await screen.findByRole('button', { name: 'Concluir e ir para 3.4' })).toBeInTheDocument();
  });

  it('shows a completed lesson with the way on as its main action', async () => {
    renderAcademiaRoute(cursosPaths.lesson(lessonIds.done));

    expect(await screen.findByRole('heading', { level: 1, name: '3.1 Germinação e mudas' })).toBeInTheDocument();
    expect(screen.getByText('Aula concluída')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Próxima: 3.2 Espaçamento e transplante' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Concluir/ })).not.toBeInTheDocument();
  });

  it('says a locked lesson is still closed, with the way back to the Academia', async () => {
    renderAcademiaRoute(cursosPaths.lesson(lessonIds.pruning));

    expect(await screen.findByRole('alert')).toHaveTextContent('Esta aula ainda está fechada.');
    expect(screen.getByRole('heading', { level: 1, name: 'Aula' })).toBeInTheDocument();
  });

  it('says so when the lesson does not exist, and tries again after a failure', async () => {
    renderAcademiaRoute(cursosPaths.lesson('00000000-0000-4000-8000-000000000000'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não encontramos a aula.');
  });

  it('tries the lesson again after a failure', async () => {
    server.use(...academyLearningHandlers({ learning: 'error' }));
    renderAcademiaRoute(cursosPaths.lesson(lesson.id));

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar a aula.');
    server.use(...academyLearningHandlers());
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('heading', { level: 1, name: '3.3 Treinamento de plantas' })).toBeInTheDocument();
  });
});
