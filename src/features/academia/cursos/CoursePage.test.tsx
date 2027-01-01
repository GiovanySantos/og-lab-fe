import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';

import courseDefault from '../../../../contracts/academy/v1/course.default.json';
import courseFree from '../../../../contracts/academy/v1/course.free.json';
import unavailable from '../../../../contracts/academy/v1/unavailable.json';
import { academyLearningHandlers } from '../../../mocks/academyLearningHandlers';
import { renderAcademiaRoute } from '../../../test/renderRoute';
import { server } from '../../../test/server';
import { cursosPaths } from './cursosPaths';

const course = courseDefault.body.course;
const [firstModule] = course.modules;
const [firstLesson] = firstModule?.lessons ?? [];

describe('CoursePage', () => {
  it('shows the course, its progress and the way to go on', async () => {
    renderAcademiaRoute(cursosPaths.course(course.id));

    expect(await screen.findByRole('heading', { level: 1, name: 'Técnicas de Cultivo' })).toHaveFocus();
    expect(screen.getByText('com @prof_ana')).toBeInTheDocument();
    expect(screen.getByText('5 aulas · 1h17')).toBeInTheDocument();
    expect(screen.getByText('Para Novato, plano Básico')).toBeInTheDocument();
    expect(screen.getByText('Trilha Novato · curso 3 de 5')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Progresso de Técnicas de Cultivo' })).toHaveAttribute('aria-valuenow', '40');
    expect(screen.getByText('40% · 2 de 5 aulas')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Continuar: 3.3 Treinamento de plantas' })).toHaveAttribute(
      'href',
      cursosPaths.lesson('2f8a1c40-6d2e-4f3a-9b04-7c8d9e0f1a03'),
    );
    expect(screen.getByRole('link', { name: 'Material na Biblioteca' })).toHaveAttribute('href', `/biblioteca/${course.supportText.id}`);
    expect(screen.getByRole('link', { name: 'Guia do Cultivador' })).toHaveAttribute('href', '/academia');
  });

  it('lists the modules in order, with open lessons as links and closed ones as text', async () => {
    renderAcademiaRoute(cursosPaths.course(course.id));

    const modules = await screen.findByRole('region', { name: 'Módulos e aulas' });
    expect(within(modules).getByText('2 de 5 concluídas')).toBeInTheDocument();
    expect(within(modules).getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual([
      'Módulo 1 · Primeiros passos',
      'Módulo 2 · Manejo',
      'Módulo 3 · Poda',
    ]);
    expect(within(modules).getByText('Concluído')).toBeInTheDocument();

    const first = within(modules).getByRole('list', { name: 'Módulo 1 · Primeiros passos' });
    expect(within(first).getByRole('link', { name: /3\.1 Germinação e mudas, concluída/ })).toBeInTheDocument();

    const current = within(modules).getByRole('link', { name: /3\.3 Treinamento de plantas, em andamento/ });
    expect(current).toHaveAttribute('aria-current', 'step');
    expect(within(current).getByText('7 de 18 min')).toBeInTheDocument();

    const closed = within(modules).getByRole('list', { name: 'Módulo 3 · Poda' });
    expect(within(closed).queryByRole('link')).not.toBeInTheDocument();
    expect(within(closed).getByRole('listitem')).toHaveTextContent('3.5 Poda e desfolha, bloqueada');
    expect(within(closed).getByText('Abre ao concluir o Módulo 2')).toBeInTheDocument();
  });

  it('shows a free course with no teacher, audience, cover or support text', async () => {
    renderAcademiaRoute(cursosPaths.course(courseFree.body.course.id));

    expect(await screen.findByRole('heading', { level: 1, name: 'Regar sem errar' })).toBeInTheDocument();
    expect(screen.queryByText(/^com @/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Para /)).not.toBeInTheDocument();
    expect(screen.getByText('Aulas em qualquer ordem')).toBeInTheDocument();
    expect(screen.getByText('Cursos avulsos · curso 1 de 3')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Material na Biblioteca' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Continuar: 1\.3/ })).toBeInTheDocument();
  });

  it('offers «Começar» before anything was watched', async () => {
    const fresh = {
      ...course,
      track: null,
      positionInTrack: null,
      progress: { completedLessons: 0, lessons: 1, percent: 0 },
      nextLessonId: firstLesson?.id,
      modules: [{ ...firstModule, completed: false, lessons: [{ ...firstLesson, completed: false, positionSeconds: 0 }] }],
    };
    server.use(http.get('/academy/courses/:id', () => HttpResponse.json({ course: fresh })));
    renderAcademiaRoute(cursosPaths.course(course.id));

    expect(await screen.findByRole('link', { name: 'Começar: 3.1 Germinação e mudas' })).toBeInTheDocument();
    const about = screen.getByRole('region', { name: 'Sobre o curso' });
    expect(within(about).getByRole('link', { name: 'Academia OG' })).toHaveAttribute('href', '/academia');
    expect(screen.queryByText(/^Trilha/)).not.toBeInTheDocument();
  });

  it('offers «Rever» once every lesson is done', async () => {
    const done = {
      ...course,
      progress: { completedLessons: 1, lessons: 1, percent: 100 },
      nextLessonId: null,
      modules: [{ ...firstModule, lessons: [firstLesson] }],
    };
    server.use(http.get('/academy/courses/:id', () => HttpResponse.json({ course: done })));
    renderAcademiaRoute(cursosPaths.course(course.id));

    expect(await screen.findByRole('link', { name: 'Rever: 3.1 Germinação e mudas' })).toBeInTheDocument();
  });

  it('offers no way on when every lesson left is closed', async () => {
    const closed = { ...course, nextLessonId: null };
    server.use(http.get('/academy/courses/:id', () => HttpResponse.json({ course: closed })));
    renderAcademiaRoute(cursosPaths.course(course.id));

    expect(await screen.findByRole('heading', { level: 1, name: 'Técnicas de Cultivo' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^(Continuar|Começar|Rever):/ })).not.toBeInTheDocument();
  });

  it('says so when the course does not exist for the reader', async () => {
    renderAcademiaRoute(cursosPaths.course('00000000-0000-4000-8000-000000000000'));

    expect(await screen.findByRole('alert')).toHaveTextContent('Não encontramos o curso.');
    expect(screen.getByRole('heading', { level: 1, name: 'Curso' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
  });

  it('tries again after a failure', async () => {
    server.use(...academyLearningHandlers({ learning: 'error' }));
    renderAcademiaRoute(cursosPaths.course(course.id));

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar o curso.');
    server.use(...academyLearningHandlers());
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Técnicas de Cultivo' })).toBeInTheDocument();
    expect(unavailable.status).toBe(503);
  });
});
