import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';

import { academyHandlers } from '../../mocks/academyHandlers';
import { renderAcademiaRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { academyPaths } from './api/academyQueries';

function coursesRegion() {
  return screen.getByRole('region', { name: 'Cursos gravados' });
}

describe('CoursesSection', () => {
  it('reports loading and then the loaded list in one status region kept from the start', async () => {
    renderAcademiaRoute('/academia');

    const status = within(coursesRegion()).getByRole('status');

    expect(status).toHaveTextContent('Carregando cursos…');
    expect(await within(coursesRegion()).findAllByRole('article')).toHaveLength(3);
    expect(within(coursesRegion()).getByRole('status')).toBe(status);
    expect(status).toHaveTextContent('Cursos carregados');
  });

  it.each([
    ['Fundamentos OG', '8 aulas gravadas', 'Não iniciado', '0', 'Começar curso'],
    ['História e cultura', '6 aulas gravadas', 'Em andamento', '50', 'Continuar curso'],
    ['Genética e pesquisa', '5 aulas gravadas', 'Concluído', '100', 'Rever curso'],
  ])(
    'shows %s with its lessons, progress in text and bar, and an unavailable action',
    async (title, lessons, status, percent, action) => {
      renderAcademiaRoute('/academia');

      const card = await within(coursesRegion()).findByRole('article', { name: title });
      const button = within(card).getByRole('button', { name: action });

      expect(within(card).getByText(lessons)).toBeInTheDocument();
      expect(within(card).getByText(status)).toBeInTheDocument();
      expect(within(card).getByText(`${percent}%`)).toBeInTheDocument();
      expect(
        within(card).getByRole('progressbar', { name: `Progresso de ${title}` }),
      ).toHaveAttribute('aria-valuenow', percent);
      expect(button).toBeDisabled();
      expect(button).toHaveAccessibleDescription('Em breve: página do curso');
    },
  );

  it('writes "1 aula gravada" in the singular', async () => {
    server.use(
      http.get(academyPaths.courses, () =>
        HttpResponse.json({
          courses: [
            {
              id: 'crs_1',
              title: 'Curso curto',
              lessonCount: 1,
              progress: { status: 'notStarted', percent: 0 },
            },
          ],
        }),
      ),
    );
    renderAcademiaRoute('/academia');

    const card = await within(coursesRegion()).findByRole('article', { name: 'Curso curto' });

    expect(within(card).getByText('1 aula gravada')).toBeInTheDocument();
  });

  it('says there is no course when the list is empty', async () => {
    server.use(...academyHandlers({ courses: 'empty', liveClasses: 'default' }));
    renderAcademiaRoute('/academia');

    const status = within(coursesRegion()).getByRole('status');

    expect(
      await within(coursesRegion()).findByText('Nenhum curso disponível no momento.'),
    ).toBe(status);
    expect(within(coursesRegion()).queryAllByRole('article')).toHaveLength(0);
  });

  it('shows an error whose "Tentar novamente" keeps focus in the section and loads the courses again', async () => {
    server.use(...academyHandlers({ courses: 'error', liveClasses: 'default' }));
    const user = userEvent.setup();
    renderAcademiaRoute('/academia');

    expect(await within(coursesRegion()).findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar os cursos.',
    );
    expect(screen.queryByText('Course catalog is temporarily unavailable.')).not.toBeInTheDocument();

    const retry = within(coursesRegion()).getByRole('button', { name: 'Tentar novamente' });
    const heading = within(coursesRegion()).getByRole('heading', { level: 2, name: 'Cursos gravados' });

    expect(retry).toHaveAccessibleDescription('Não foi possível carregar os cursos.');

    server.resetHandlers();
    await user.click(retry);

    expect(document.activeElement).not.toBe(document.body);
    expect(heading).toHaveFocus();
    expect(await within(coursesRegion()).findAllByRole('article')).toHaveLength(3);
    expect(within(coursesRegion()).queryByRole('alert')).not.toBeInTheDocument();
    expect(heading).toHaveFocus();
  });

  it.each([
    ['a body outside the contract', () => HttpResponse.json({ courses: [{ id: 42 }] })],
    ['an HTML page', () => HttpResponse.html('<!doctype html><html><body>OGLAB</body></html>')],
  ])('shows the error state for a 200 response with %s', async (_case, resolver) => {
    server.use(http.get(academyPaths.courses, resolver));
    renderAcademiaRoute('/academia');

    expect(await within(coursesRegion()).findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar os cursos.',
    );
    expect(within(coursesRegion()).queryAllByRole('article')).toHaveLength(0);
  });
});
