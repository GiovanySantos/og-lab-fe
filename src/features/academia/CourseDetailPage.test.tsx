import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';

import courseDefault from '../../../contracts/academy/v1/course.default.json';
import coursesDefault from '../../../contracts/academy/v1/courses.default.json';
import coverDefault from '../../../contracts/academy/v1/cover.default.json';
import { academyHandlers } from '../../mocks/academyHandlers';
import { expectFocusedPageTitle } from '../../test/pageTitle';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { coursePagePath, lessonPagePath } from './academiaPaths';
import { academyPaths, coursePaths } from './api/academyQueries';
// Loaded up front, so the lazy route resolves at once.
import './CourseDetailPage';

const { course } = courseDefault.body;
const path = coursePagePath(course.id);

/** The default course with some of it changed, answered to this test only. */
function serveCourse(change: Readonly<Record<string, unknown>>) {
  server.use(http.get(coursePaths.course(course.id), () => HttpResponse.json({ course: { ...course, ...change } })));
}

describe('CourseDetailPage', () => {
  it('shows the course, where it goes on, and its lessons in order', async () => {
    renderRoute(path);
    await expectFocusedPageTitle('Fundamentos OG');
    const about = within(screen.getByRole('region', { name: 'Curso' }));

    expect(document.title).toBe('Fundamentos OG · Academia OG · OGLAB');
    expect(about.getByText(course.description)).toBeInTheDocument();
    expect(about.getByText('4 de 8 aulas · 50%')).toBeInTheDocument();
    expect(about.getByText('A seguir: Análise de resultados')).toBeInTheDocument();
    expect(about.getByRole('link', { name: 'Continuar curso' })).toHaveAttribute(
      'href',
      lessonPagePath(course.id, '1a000005-1111-4111-8111-000000000005'),
    );
    expect(about.getByRole('link', { name: 'Voltar à Academia OG' })).toHaveAttribute('href', '/academia');

    const lessons = within(screen.getByRole('list', { name: 'Aulas do curso' })).getAllByRole('link');
    expect(lessons.map((lesson) => lesson.textContent)).toEqual([
      'Aula 1: IntroduçãoConcluídaDuração: 12:22',
      'Aula 2: Conceitos básicosConcluídaDuração: 16:55',
      'Aula 3: Ferramentas essenciaisConcluídaDuração: 14:44',
      'Aula 4: Aplicação práticaConcluídaDuração: 21:00',
      '5Aula 5: Análise de resultadosParou em 06:12Duração: 16:42',
      '6Aula 6: OtimizaçãoNão iniciadaDuração: 15:30',
      '7Aula 7: Estudo de casoNão iniciadaDuração: 24:48',
      '8Aula 8: ConclusãoNão iniciadaDuração: 06:50',
    ]);
  });

  it('puts the cover behind the course, hidden from screen readers', async () => {
    renderRoute(path);
    await expectFocusedPageTitle('Fundamentos OG');
    const about = screen.getByRole('region', { name: 'Curso' });

    await waitFor(() => {
      expect(about.querySelector('img')).toHaveAttribute(
        'src',
        `data:image/jpeg;base64,${coverDefault.body.cover.jpegBase64}`,
      );
    });
    expect(about.querySelector('img')).toHaveAttribute('alt', '');
  });

  it('has no photo and asks for none when the course has no cover', async () => {
    let asked = false;
    serveCourse({ coverVersion: null, description: '' });
    server.use(
      http.get(coursePaths.cover(course.id), () => {
        asked = true;
        return HttpResponse.json(coverDefault.body);
      }),
    );
    renderRoute(path);
    await expectFocusedPageTitle('Fundamentos OG');

    expect(screen.getByRole('region', { name: 'Curso' }).querySelector('img')).toBeNull();
    expect(asked).toBe(false);
  });

  it.each([
    ['notStarted', 0, 'Começar curso', 'A seguir: Introdução'],
    ['completed', 100, 'Rever curso', 'Você concluiu este curso.'],
  ])('words its action for a course %s', async (status, percent, action, line) => {
    serveCourse({
      progress: { status, percent },
      lessons: course.lessons.map((lesson) => ({ ...lesson, positionSeconds: 0, completed: status === 'completed' })),
    });
    renderRoute(path);

    expect(await screen.findByRole('link', { name: action })).toHaveAttribute(
      'href',
      lessonPagePath(course.id, course.lessons[0]?.id ?? ''),
    );
    expect(screen.getByText(line)).toBeInTheDocument();
  });

  it('goes on where the Academia OG says, not at an older lesson left halfway', async () => {
    const lesson = course.lessons[6];
    server.use(
      http.get(academyPaths.courses, () =>
        HttpResponse.json({
          ...coursesDefault.body,
          continue: { ...coursesDefault.body.continue, lessonId: lesson?.id, lessonTitle: lesson?.title, lessonNumber: 7 },
        }),
      ),
    );
    renderRoute(path);

    expect(await screen.findByText('A seguir: Estudo de caso')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Continuar curso' })).toHaveAttribute(
      'href',
      lessonPagePath(course.id, lesson?.id ?? ''),
    );
  });

  it.each([
    ['the server does not know it, or it is a draft', '00000000-0000-4000-8000-000000000000'],
    ['its address is malformed', 'fundamentos'],
  ])('says a course is gone when %s', async (_case, id) => {
    renderRoute(coursePagePath(id));

    expect(await screen.findByRole('alert')).toHaveTextContent('Este curso não está mais disponível.');
    expect(screen.getByRole('link', { name: 'Voltar à Academia OG' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
  });

  it('tries again after a failure, with focus kept on the page', async () => {
    const user = userEvent.setup();
    server.use(...academyHandlers({ courses: 'error', liveClasses: 'default' }));
    renderRoute(path);

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar o curso.');
    server.use(...academyHandlers({ courses: 'default', liveClasses: 'default' }));
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    await expectFocusedPageTitle('Fundamentos OG');
  });
});
