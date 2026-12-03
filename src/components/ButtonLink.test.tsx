import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import { ButtonLink } from './ButtonLink';
import { buttonClasses } from './buttonClasses';

describe('ButtonLink', () => {
  it('is a link with the look and pointer of a button of its variant', () => {
    render(
      <MemoryRouter>
        <ButtonLink to="/academia/aula-ao-vivo/lvc_4h7q1r" variant="secondary" className="w-full">
          Ver detalhes
        </ButtonLink>
      </MemoryRouter>,
    );

    const link = screen.getByRole('link', { name: 'Ver detalhes' });

    expect(link).toHaveAttribute('href', '/academia/aula-ao-vivo/lvc_4h7q1r');
    expect(link.className).toContain(buttonClasses('secondary'));
    expect(link.className).toContain('cursor-pointer');
    expect(link.className).toContain('w-full');
  });

  it('is primary by default and never looks unavailable', () => {
    render(
      <MemoryRouter>
        <ButtonLink to="/academia">Ver aula ao vivo</ButtonLink>
      </MemoryRouter>,
    );

    const link = screen.getByRole('link', { name: 'Ver aula ao vivo' });

    expect(link.className).toContain(buttonClasses('primary'));
    expect(link.className).not.toContain('border-dashed');
  });
});
