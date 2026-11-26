import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { academyHandlers } from '../../mocks/academyHandlers';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';

const sectionNames = ['Cursos gravados', 'Aulas ao vivo'];

describe('AcademiaPage', () => {
  it('shows the area title with its subtitle', () => {
    renderRoute('/academia');

    expect(screen.getByRole('heading', { level: 1, name: 'Academia OG' })).toBeInTheDocument();
    expect(screen.getByText('Conhecimento que impulsiona sua jornada.')).toBeInTheDocument();
  });

  it('separates recorded courses and live classes in two labelled sections, in this order', () => {
    renderRoute('/academia');

    const sectionTitles = screen
      .getAllByRole('heading', { level: 2 })
      .map((heading) => heading.textContent);

    expect(sectionTitles).toEqual(sectionNames);
    for (const name of sectionNames) {
      expect(screen.getByRole('region', { name })).toBeInTheDocument();
    }
  });

  it('keeps nothing on a card clickable while no detail screen exists', async () => {
    renderRoute('/academia');

    for (const name of sectionNames) {
      const region = screen.getByRole('region', { name });
      const cards = await within(region).findAllByRole('article');

      expect(within(region).queryAllByRole('link')).toHaveLength(0);
      expect(region.querySelectorAll('[role="button"]')).toHaveLength(0);
      for (const button of within(region).getAllByRole('button')) {
        expect(button).toBeDisabled();
      }
      expect(cards.length).toBeGreaterThan(0);
      for (const element of [region, ...region.querySelectorAll('*')]) {
        expect(element.getAttribute('class') ?? '').not.toMatch(/hover:|cursor-pointer/);
      }
    }
  });

  it('lets one section fail while the other shows its cards', async () => {
    server.use(...academyHandlers({ courses: 'error', liveClasses: 'default' }));
    renderRoute('/academia');

    const courses = screen.getByRole('region', { name: 'Cursos gravados' });
    const liveClasses = screen.getByRole('region', { name: 'Aulas ao vivo' });

    expect(await within(courses).findByRole('alert')).toBeInTheDocument();
    expect(await within(liveClasses).findAllByRole('article')).toHaveLength(3);
  });
});
