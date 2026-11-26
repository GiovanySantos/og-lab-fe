import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { academyHandlers } from '../../mocks/academyHandlers';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';

function coursesRegion() {
  return screen.getByRole('region', { name: 'Cursos gravados' });
}

describe('CoursesSection', () => {
  it('says the courses are loading, then shows one card per course', async () => {
    renderRoute('/academia');

    expect(within(coursesRegion()).getByRole('status')).toHaveTextContent('Carregando cursos…');
    expect(await within(coursesRegion()).findAllByRole('article')).toHaveLength(3);
    expect(within(coursesRegion()).queryByRole('status')).not.toBeInTheDocument();
  });

  it.each([
    ['Fundamentos OG', '8 aulas gravadas', 'Não iniciado', '0', 'Começar curso'],
    ['História e cultura', '6 aulas gravadas', 'Em andamento', '50', 'Continuar curso'],
    ['Genética e pesquisa', '5 aulas gravadas', 'Concluído', '100', 'Rever curso'],
  ])(
    'shows %s with its lessons, progress in text and bar, and an unavailable action',
    async (title, lessons, status, percent, action) => {
      renderRoute('/academia');

      const card = await within(coursesRegion()).findByRole('article', { name: title });
      const button = within(card).getByRole('button', { name: action });

      expect(within(card).getByText(lessons)).toBeInTheDocument();
      expect(within(card).getByText(status)).toBeInTheDocument();
      expect(within(card).getByText(`${percent}%`)).toBeInTheDocument();
      expect(within(card).getByRole('progressbar', { name: 'Progresso do curso' })).toHaveAttribute(
        'aria-valuenow',
        percent,
      );
      expect(button).toBeDisabled();
      expect(button).toHaveAccessibleDescription('Em breve: detalhe do curso na próxima etapa');
    },
  );

  it('says there is no course when the list is empty', async () => {
    server.use(...academyHandlers({ courses: 'empty', liveClasses: 'default' }));
    renderRoute('/academia');

    expect(
      await within(coursesRegion()).findByText('Nenhum curso disponível no momento.'),
    ).toBeInTheDocument();
    expect(within(coursesRegion()).queryAllByRole('article')).toHaveLength(0);
  });

  it('shows an error whose "Tentar novamente" loads the courses again', async () => {
    server.use(...academyHandlers({ courses: 'error', liveClasses: 'default' }));
    const user = userEvent.setup();
    renderRoute('/academia');

    expect(await within(coursesRegion()).findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar os cursos.',
    );
    expect(screen.queryByText('Course catalog is temporarily unavailable.')).not.toBeInTheDocument();

    server.resetHandlers();
    await user.click(within(coursesRegion()).getByRole('button', { name: 'Tentar novamente' }));

    expect(await within(coursesRegion()).findAllByRole('article')).toHaveLength(3);
    expect(within(coursesRegion()).queryByRole('alert')).not.toBeInTheDocument();
  });
});
