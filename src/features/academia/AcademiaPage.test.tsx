import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderRoute } from '../../test/renderRoute';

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

    expect(sectionTitles).toEqual(['Cursos gravados', 'Aulas ao vivo']);
    expect(screen.getByRole('region', { name: 'Cursos gravados' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Aulas ao vivo' })).toBeInTheDocument();
  });
});
