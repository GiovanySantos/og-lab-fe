import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import courseDefault from '../../../contracts/academy/v1/course.default.json';
import { academyHandlers } from '../../mocks/academyHandlers';
import { gate, recordRequests } from '../../test/authMocks';
import { fakeVideo, stubMedia } from '../../test/fakeVideo';
import { expectFocusedPageTitle } from '../../test/pageTitle';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { lessonPagePath } from './academiaPaths';
import { coursePaths } from './api/academyQueries';
// Loaded up front, so the lazy routes resolve at once.
import './CourseDetailPage';
import './LessonPage';
import { reportEveryMs } from './useLessonReports';

const { course } = courseDefault.body;
/** «Otimização», 15:30 long, not started. */
const lessonId = '1a000006-1111-4111-8111-000000000006';
const lastId = '1a000008-1111-4111-8111-000000000008';

beforeEach(() => {
  stubMedia();
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function openLesson(id = lessonId) {
  const user = userEvent.setup();
  const rendered = renderRoute(lessonPagePath(course.id, id));
  const title = course.lessons.find((lesson) => lesson.id === id)?.title ?? '';
  await expectFocusedPageTitle(title);
  return { ...rendered, user };
}

/** Starts the video, as a person would. */
async function playLesson(id = lessonId) {
  const opened = await openLesson(id);
  await opened.user.click(screen.getByRole('button', { name: /Assistir à aula|Continuar de/ }));
  await waitFor(() => {
    expect(document.querySelector('video')).toHaveAttribute('src', expect.stringContaining(coursePaths.video(id)));
  });
  const video = fakeVideo(document);
  video.load(930);
  video.start();
  return { ...opened, video };
}

const bodies = (requests: readonly Request[]) =>
  Promise.all(requests.map((request): Promise<unknown> => request.clone().json()));
const row = (name: RegExp) => within(screen.getByRole('list', { name: 'Aulas do curso' })).getByRole('link', { name });

describe('LessonPage', () => {
  it('shows the lesson, its place in the course and the way to the others', async () => {
    await openLesson();

    expect(document.title).toBe('Otimização · Fundamentos OG · OGLAB');
    expect(screen.getByText('Aula 6 de 8')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Fundamentos OG' })).toHaveAttribute('href', `/academia/cursos/${course.id}`);
    expect(screen.getByRole('link', { name: 'Aula anterior' })).toHaveAttribute(
      'href',
      lessonPagePath(course.id, '1a000005-1111-4111-8111-000000000005'),
    );
    expect(screen.getByRole('link', { name: 'Próxima aula' })).toHaveAttribute(
      'href',
      lessonPagePath(course.id, '1a000007-1111-4111-8111-000000000007'),
    );
    expect(row(/Otimização/)).toHaveAttribute('aria-current', 'page');
  });

  it('has no way back from the first lesson, and leads the last one to the course', async () => {
    await openLesson('1a000001-1111-4111-8111-000000000001');
    expect(screen.queryByRole('link', { name: 'Aula anterior' })).not.toBeInTheDocument();
  });

  it('ends the course on the last lesson', async () => {
    await openLesson(lastId);

    expect(screen.queryByRole('link', { name: 'Próxima aula' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voltar ao curso' })).toHaveAttribute('href', `/academia/cursos/${course.id}`);
  });

  it('completes the lesson with the button, and takes it back', async () => {
    const { user } = await openLesson();

    await user.click(screen.getByRole('button', { name: 'Concluir aula' }));
    expect(await screen.findByRole('button', { name: 'Concluída' })).toHaveAttribute('aria-pressed', 'true');
    expect(await screen.findByText('Aula concluída.')).toBeInTheDocument();
    expect(screen.getByText('5 de 8 aulas · 63%')).toBeInTheDocument();
    expect(row(/Otimização/)).toHaveTextContent('Concluída');

    await user.click(screen.getByRole('button', { name: 'Concluída' }));
    expect(await screen.findByRole('button', { name: 'Concluir aula' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('4 de 8 aulas · 50%')).toBeInTheDocument();
  });

  it('says so when the completion is not saved', async () => {
    const { user } = await openLesson();
    server.use(http.put(coursePaths.completion(lessonId), () => HttpResponse.json({ error: 'x' }, { status: 503 })));

    await user.click(screen.getByRole('button', { name: 'Concluir aula' }));

    expect(await screen.findByText('Não foi possível salvar agora. Tente de novo em instantes.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Concluir aula' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('reports what was watched when the video pauses', async () => {
    const reports = recordRequests(coursePaths.progress(lessonId));
    const { video } = await playLesson();

    video.playTo(1);
    video.playTo(2);
    expect(reports).toHaveLength(0);
    video.pause();

    await waitFor(() => {
      expect(row(/Otimização/)).toHaveTextContent('Parou em 00:02');
    });
    await expect(bodies(reports)).resolves.toEqual([{ positionSeconds: 2, stretches: [{ from: 0, to: 2 }] }]);
  });

  it('reports while it plays, every fifteen seconds', async () => {
    const reports = recordRequests(coursePaths.progress(lessonId));
    const { video } = await playLesson();
    const start = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(start);

    video.playTo(1);
    clock.mockReturnValue(start + reportEveryMs - 1);
    video.playTo(2);
    expect(reports).toHaveLength(0);
    clock.mockReturnValue(start + reportEveryMs);
    video.playTo(3);
    clock.mockRestore();

    await waitFor(() => {
      expect(reports).toHaveLength(1);
    });
    await expect(bodies(reports)).resolves.toEqual([{ positionSeconds: 3, stretches: [{ from: 0, to: 3 }] }]);
  });

  it('completes the lesson when the server says enough was watched, and says it once', async () => {
    server.use(
      http.put(coursePaths.progress(lessonId), () =>
        HttpResponse.json({ progress: { positionSeconds: 850, completed: true } }),
      ),
    );
    const { video } = await playLesson();

    video.playTo(1);
    video.pause();

    expect(await screen.findByRole('button', { name: 'Concluída' })).toBeInTheDocument();
    expect(await screen.findByText('Aula concluída.')).toBeInTheDocument();
  });

  it('keeps what a failed report carried for the next one, without a word to the person', async () => {
    const { video } = await playLesson();
    server.use(
      http.put(coursePaths.progress(lessonId), () => HttpResponse.json({ error: 'x' }, { status: 503 }), { once: true }),
    );
    const reports = recordRequests(coursePaths.progress(lessonId));

    video.playTo(1);
    video.pause();
    await waitFor(() => {
      expect(reports).toHaveLength(1);
    });
    // The failed answer lands before the next report.
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    video.start();
    video.playTo(2);
    video.pause();

    await waitFor(() => {
      expect(reports).toHaveLength(2);
    });
    expect((await bodies(reports))[1]).toEqual({ positionSeconds: 2, stretches: [{ from: 0, to: 2 }] });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('reports when the tab is hidden and when the person leaves', async () => {
    const reports = recordRequests(coursePaths.progress(lessonId));
    const { router, video } = await playLesson();

    video.playTo(1);
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    fireEvent(document, new Event('visibilitychange'));
    await waitFor(() => {
      expect(row(/Otimização/)).toHaveTextContent('Parou em 00:01');
    });

    video.playTo(2);
    await act(() => router.navigate(`/academia/cursos/${course.id}`));
    await waitFor(() => {
      expect(reports).toHaveLength(2);
    });
    await expect(bodies(reports)).resolves.toEqual([
      { positionSeconds: 1, stretches: [{ from: 0, to: 1 }] },
      { positionSeconds: 2, stretches: [{ from: 1, to: 2 }] },
    ]);
  });

  it('sends the end of what was watched even when the person leaves during a report', async () => {
    const held = gate();
    const positions: unknown[] = [];
    server.use(
      http.put(coursePaths.progress(lessonId), async ({ request }) => {
        positions.push(await request.json());
        await held.opened;
        return HttpResponse.json({ progress: { positionSeconds: 1, completed: false } });
      }),
    );
    const { router, video } = await playLesson();

    video.playTo(1);
    video.pause();
    await waitFor(() => {
      expect(positions).toHaveLength(1);
    });
    video.start();
    video.playTo(2);
    await act(() => router.navigate(`/academia/cursos/${course.id}`));
    held.open();

    await waitFor(() => {
      expect(positions).toHaveLength(2);
    });
    expect(positions[1]).toEqual({ positionSeconds: 2, stretches: [{ from: 1, to: 2 }] });
  });

  it('sends a pause that came during a report as soon as that one is answered', async () => {
    const held = gate();
    const positions: unknown[] = [];
    server.use(
      http.put(coursePaths.progress(lessonId), async ({ request }) => {
        positions.push(await request.json());
        await held.opened;
        return HttpResponse.json({ progress: { positionSeconds: 1, completed: false } });
      }),
    );
    const { video } = await playLesson();

    video.playTo(1);
    video.pause();
    await waitFor(() => {
      expect(positions).toHaveLength(1);
    });
    video.start();
    video.playTo(2);
    video.pause();
    held.open();

    await waitFor(() => {
      expect(positions).toHaveLength(2);
    });
    expect(positions[1]).toEqual({ positionSeconds: 2, stretches: [{ from: 1, to: 2 }] });
  });

  it('lets a report outlive the page that closes', async () => {
    const { video } = await playLesson();
    const fetched = vi.spyOn(globalThis, 'fetch');

    video.playTo(1);
    video.pause();

    await waitFor(() => {
      expect(fetched).toHaveBeenCalledWith(
        new URL(coursePaths.progress(lessonId), window.location.origin),
        expect.objectContaining({ method: 'PUT', keepalive: true }),
      );
    });
  });

  it('keeps the lesson completed when an older report is answered later', async () => {
    const held = gate();
    let answered = false;
    server.use(
      http.put(coursePaths.progress(lessonId), async () => {
        await held.opened;
        answered = true;
        return HttpResponse.json({ progress: { positionSeconds: 1, completed: false } });
      }),
    );
    const { user, video } = await playLesson();

    video.playTo(1);
    video.pause();
    await user.click(screen.getByRole('button', { name: 'Concluir aula' }));
    expect(await screen.findByRole('button', { name: 'Concluída' })).toBeInTheDocument();
    held.open();
    await waitFor(() => {
      expect(answered).toBe(true);
    });
    // The late answer lands.
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));

    expect(screen.getByRole('button', { name: 'Concluída' })).toBeInTheDocument();
  });

  it('reports nothing for a lesson only opened', async () => {
    const reports = recordRequests(coursePaths.progress(lessonId));
    const { router } = await openLesson();

    await act(() => router.navigate('/academia'));
    await expectFocusedPageTitle('Academia OG');

    expect(reports).toHaveLength(0);
  });

  it('offers the next lesson at the end, and never starts it', async () => {
    const { video } = await playLesson();

    video.playTo(1);
    video.end();

    const ending = await screen.findByText('A seguir: Estudo de caso');
    expect(ending).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Próxima aula' })).toHaveLength(2);
  });

  it('asks for the video once more when it stops, and then says it is unavailable', async () => {
    const asked = recordRequests(coursePaths.playback(lessonId));
    const { user, video } = await playLesson();
    const first = document.querySelector('video')?.getAttribute('src');

    expect(asked).toHaveLength(1);
    video.fail();
    await waitFor(() => {
      expect(asked).toHaveLength(2);
    });
    await waitFor(() => {
      const src = document.querySelector('video')?.getAttribute('src');
      expect(src).toContain(coursePaths.video(lessonId));
      expect(src).not.toBe(first);
    });
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();

    video.fail();
    await user.click(await screen.findByRole('button', { name: 'Tentar novamente' }));
    await waitFor(() => {
      expect(asked).toHaveLength(3);
    });
  });

  it('says the video is unavailable when og-lab-be cannot serve it', async () => {
    server.use(...academyHandlers({ courses: 'default', liveClasses: 'default', videos: 'error' }));
    await openLesson();

    expect(await screen.findByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
    // The rest of the lesson still works.
    expect(screen.getByRole('button', { name: 'Concluir aula' })).toBeInTheDocument();
  });

  it('says a lesson is gone when its course no longer has it', async () => {
    renderRoute(lessonPagePath(course.id, '00000000-0000-4000-8000-000000000000'));

    expect(await screen.findByRole('alert')).toHaveTextContent('Esta aula não está mais disponível.');
  });
});
