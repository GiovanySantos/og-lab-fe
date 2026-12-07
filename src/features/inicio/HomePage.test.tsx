import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import { HomePage } from './HomePage';

function renderHome(name?: string) {
  render(
    <MemoryRouter>
      <HomePage name={name} />
    </MemoryRouter>,
  );
  return screen.getByRole('heading', { level: 1 });
}

describe('HomePage', () => {
  it('greets with «Olá!» when there is no name', () => {
    expect(renderHome()).toHaveTextContent(/^Olá!$/);
    expect(document.title).toBe('Início · OGLAB');
  });

  it('greets with «Olá!» when the name is blank', () => {
    expect(renderHome('   ')).toHaveTextContent(/^Olá!$/);
  });

  it('greets by the trimmed name', () => {
    expect(renderHome('  Ana Souza ')).toHaveTextContent(/^Olá, Ana Souza!$/);
  });
});
