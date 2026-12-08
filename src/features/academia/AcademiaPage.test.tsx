import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { academyHandlers } from '../../mocks/academyHandlers';
import { renderAcademiaRoute } from '../../test/renderRoute';
import { server } from '../../test/server';

const sectionNames = ['Cursos gravados', 'Aulas ao vivo'];

describe('AcademiaPage', () => {
  it('shows the area title with its subtitle', () => {
    renderAcademiaRoute('/academia');

    expect(screen.getByRole('heading', { level: 1, name: 'Academia OG' })).toBeInTheDocument();
    expect(screen.getByText('Conhecimento que impulsiona sua jornada.')).toBeInTheDocument();
  });

  it('separates recorded courses and live classes in two labelled sections, in this order', () => {
    renderAcademiaRoute('/academia');

    const sectionTitles = screen
      .getAllByRole('heading', { level: 2 })
      .map((heading) => heading.textContent);

    expect(sectionTitles).toEqual(sectionNames);
    for (const name of sectionNames) {
      expect(screen.getByRole('region', { name })).toBeInTheDocument();
    }
  });

  it('keeps nothing on a course card clickable while no course page exists', async () => {
    renderAcademiaRoute('/academia');

    const region = screen.getByRole('region', { name: 'Cursos gravados' });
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
  });

  it('makes only the action of each live class card a link, never the card itself', async () => {
    renderAcademiaRoute('/academia');

    const region = screen.getByRole('region', { name: 'Aulas ao vivo' });
    const cards = await within(region).findAllByRole('article');
    const links = within(region).getAllByRole('link');

    expect(links).toHaveLength(cards.length);
    expect(region.querySelectorAll('button, [role="button"]')).toHaveLength(0);
    for (const card of cards) {
      expect(within(card).getAllByRole('link')).toHaveLength(1);
    }
    for (const element of [region, ...region.querySelectorAll('*')]) {
      if (element.tagName !== 'A') {
        expect(element.getAttribute('class') ?? '').not.toMatch(/hover:|cursor-pointer/);
      }
    }
  });

  it('lets one section fail while the other shows its cards', async () => {
    server.use(...academyHandlers({ courses: 'error', liveClasses: 'default' }));
    renderAcademiaRoute('/academia');

    const courses = screen.getByRole('region', { name: 'Cursos gravados' });
    const liveClasses = screen.getByRole('region', { name: 'Aulas ao vivo' });

    expect(await within(courses).findByRole('alert')).toBeInTheDocument();
    expect(await within(liveClasses).findAllByRole('article')).toHaveLength(3);
  });
});
