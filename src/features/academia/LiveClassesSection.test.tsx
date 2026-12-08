import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';

import { academyHandlers } from '../../mocks/academyHandlers';
import { renderAcademiaRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { academyPaths } from './api/academyQueries';
import { expectFocusedPageTitle } from '../../test/pageTitle';

function liveClassesRegion() {
  return screen.getByRole('region', { name: 'Aulas ao vivo' });
}

describe('LiveClassesSection', () => {
  it('reports loading and then the loaded list in one status region kept from the start', async () => {
    renderAcademiaRoute('/academia');

    const status = within(liveClassesRegion()).getByRole('status');

    expect(status).toHaveTextContent('Carregando aulas ao vivo…');
    expect(await within(liveClassesRegion()).findAllByRole('article')).toHaveLength(3);
    expect(within(liveClassesRegion()).getByRole('status')).toBe(status);
    expect(status).toHaveTextContent('Aulas ao vivo carregadas');
  });

  it.each([
    [
      'Conversa com especialistas',
      '12 nov · 19h00',
      '2026-11-12T19:00:00-03:00',
      'Ao vivo',
      'Ver aula ao vivo',
      '/academia/aula-ao-vivo/lvc_4h7q1r',
    ],
    [
      'História e cultura',
      '16 nov · 18h00',
      '2026-11-16T18:00:00-03:00',
      'Agendada',
      'Ver detalhes',
      '/academia/aula-ao-vivo/lvc_8n2w5t',
    ],
  ])(
    'shows %s with its date, status in text, no progress and a link to its page',
    async (title, date, startsAt, status, action, href) => {
      renderAcademiaRoute('/academia');

      const card = await within(liveClassesRegion()).findByRole('article', { name: title });
      const time = within(card).getByText(date);

      expect(time.tagName).toBe('TIME');
      expect(time).toHaveAttribute('datetime', startsAt);
      expect(within(card).getByText(status)).toBeInTheDocument();
      expect(within(card).queryByRole('progressbar')).not.toBeInTheDocument();
      const link = within(card).getByRole('link', { name: action });

      expect(link).toHaveAttribute('href', href);
      // Described by the card's title, never renamed by an aria-label (A11Y-M3).
      expect(link).toHaveAccessibleDescription(title);
      expect(link).not.toHaveAttribute('aria-label');
      expect(within(card).queryByRole('button')).not.toBeInTheDocument();
    },
  );

  it('opens the class page from a card, which joins nothing on its own', async () => {
    const user = userEvent.setup();
    const { router } = renderAcademiaRoute('/academia');

    const card = await within(liveClassesRegion()).findByRole('article', { name: 'Conversa com especialistas' });
    await user.click(within(card).getByRole('link', { name: 'Ver aula ao vivo' }));

    await expectFocusedPageTitle('Conversa com especialistas');
    expect(router.state.location.pathname).toBe('/academia/aula-ao-vivo/lvc_4h7q1r');
    expect(screen.getByRole('button', { name: 'Entrar na aula' })).toBeInTheDocument();
  });

  it('keeps the "Ao vivo" badge static', async () => {
    renderAcademiaRoute('/academia');

    const card = await within(liveClassesRegion()).findByRole('article', {
      name: 'Conversa com especialistas',
    });

    expect(within(card).getByText('Ao vivo').className).not.toMatch(/animate|transition/);
  });

  it('says there is no live class when the list is empty', async () => {
    server.use(...academyHandlers({ courses: 'default', liveClasses: 'empty' }));
    renderAcademiaRoute('/academia');

    expect(
      await within(liveClassesRegion()).findByText('Nenhuma aula ao vivo disponível no momento.'),
    ).toBeInTheDocument();
    expect(within(liveClassesRegion()).queryAllByRole('article')).toHaveLength(0);
  });

  it('shows an error whose "Tentar novamente" keeps focus in the section and loads the live classes again', async () => {
    server.use(...academyHandlers({ courses: 'default', liveClasses: 'error' }));
    const user = userEvent.setup();
    renderAcademiaRoute('/academia');

    expect(await within(liveClassesRegion()).findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar as aulas ao vivo.',
    );
    expect(
      screen.queryByText('Live class schedule is temporarily unavailable.'),
    ).not.toBeInTheDocument();

    const retry = within(liveClassesRegion()).getByRole('button', { name: 'Tentar novamente' });

    expect(retry).toHaveAccessibleDescription('Não foi possível carregar as aulas ao vivo.');

    server.resetHandlers();
    await user.click(retry);

    expect(document.activeElement).not.toBe(document.body);
    expect(
      within(liveClassesRegion()).getByRole('heading', { level: 2, name: 'Aulas ao vivo' }),
    ).toHaveFocus();
    expect(await within(liveClassesRegion()).findAllByRole('article')).toHaveLength(3);
  });

  it.each([
    [
      'a time sent in UTC instead of the local offset',
      () =>
        HttpResponse.json({
          liveClasses: [
            { id: 'lvc_1', title: 'Aula', startsAt: '2026-11-12T22:00:00Z', status: 'scheduled' },
          ],
        }),
    ],
    ['a body outside the contract', () => HttpResponse.json({ liveClasses: 'none' })],
    ['an HTML page', () => HttpResponse.html('<!doctype html><html><body>OGLAB</body></html>')],
  ])('shows the error state for a 200 response with %s', async (_case, resolver) => {
    server.use(http.get(academyPaths.liveClasses, resolver));
    renderAcademiaRoute('/academia');

    expect(await within(liveClassesRegion()).findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar as aulas ao vivo.',
    );
    expect(within(liveClassesRegion()).queryAllByRole('article')).toHaveLength(0);
  });
});
