import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';

import { academyHandlers } from '../../mocks/academyHandlers';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { academyPaths } from './api/academyQueries';

function liveClassesRegion() {
  return screen.getByRole('region', { name: 'Aulas ao vivo' });
}

describe('LiveClassesSection', () => {
  it('says the live classes are loading, then shows one card per class', async () => {
    renderRoute('/academia');

    expect(within(liveClassesRegion()).getByRole('status')).toHaveTextContent(
      'Carregando aulas ao vivo…',
    );
    expect(await within(liveClassesRegion()).findAllByRole('article')).toHaveLength(3);
  });

  it.each([
    [
      'Conversa com especialistas',
      '12 nov · 19h00',
      '2026-11-12T19:00:00-03:00',
      'Ao vivo',
      'Entrar na live',
      'Em breve: aula ao vivo na próxima etapa',
    ],
    [
      'História e cultura',
      '16 nov · 18h00',
      '2026-11-16T18:00:00-03:00',
      'Agendada',
      'Ver detalhes',
      'Em breve: detalhes da aula na próxima etapa',
    ],
  ])(
    'shows %s with its date, status in text, no progress and an unavailable action',
    async (title, date, startsAt, status, action, note) => {
      renderRoute('/academia');

      const card = await within(liveClassesRegion()).findByRole('article', { name: title });
      const time = within(card).getByText(date);
      const button = within(card).getByRole('button', { name: action });

      expect(time.tagName).toBe('TIME');
      expect(time).toHaveAttribute('datetime', startsAt);
      expect(within(card).getByText(status)).toBeInTheDocument();
      expect(within(card).queryByRole('progressbar')).not.toBeInTheDocument();
      expect(button).toBeDisabled();
      expect(button).toHaveAccessibleDescription(note);
    },
  );

  it('keeps the "Ao vivo" badge static', async () => {
    renderRoute('/academia');

    const card = await within(liveClassesRegion()).findByRole('article', {
      name: 'Conversa com especialistas',
    });

    expect(within(card).getByText('Ao vivo').className).not.toMatch(/animate|transition/);
  });

  it('says there is no live class when the list is empty', async () => {
    server.use(...academyHandlers({ courses: 'default', liveClasses: 'empty' }));
    renderRoute('/academia');

    expect(
      await within(liveClassesRegion()).findByText('Nenhuma aula ao vivo disponível no momento.'),
    ).toBeInTheDocument();
    expect(within(liveClassesRegion()).queryAllByRole('article')).toHaveLength(0);
  });

  it('shows an error whose "Tentar novamente" loads the live classes again', async () => {
    server.use(...academyHandlers({ courses: 'default', liveClasses: 'error' }));
    const user = userEvent.setup();
    renderRoute('/academia');

    expect(await within(liveClassesRegion()).findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar as aulas ao vivo.',
    );

    server.resetHandlers();
    await user.click(within(liveClassesRegion()).getByRole('button', { name: 'Tentar novamente' }));

    expect(await within(liveClassesRegion()).findAllByRole('article')).toHaveLength(3);
  });

  it('shows the error state for a time sent in UTC instead of the local offset', async () => {
    server.use(
      http.get(academyPaths.liveClasses, () =>
        HttpResponse.json({
          liveClasses: [
            { id: 'lvc_1', title: 'Aula', startsAt: '2026-11-12T22:00:00Z', status: 'scheduled' },
          ],
        }),
      ),
    );
    renderRoute('/academia');

    expect(await within(liveClassesRegion()).findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar as aulas ao vivo.',
    );
    expect(within(liveClassesRegion()).queryAllByRole('article')).toHaveLength(0);
  });
});
