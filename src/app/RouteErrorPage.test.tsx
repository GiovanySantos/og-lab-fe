import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderRoute } from '../test/renderRoute';

vi.mock('../features/academia/AcademiaPage', () => ({
  AcademiaPage: () => {
    throw new Error('Internal detail that must stay off the screen');
  },
}));

describe('RouteErrorPage', () => {
  it('shows a page in Portuguese, never the error text, when a screen fails', async () => {
    // React reports the caught error on the console; the screen is what matters here.
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    renderRoute('/academia');

    // Focus lands on the h1, so the failure is announced and focus is not left on <body>.
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Algo deu errado' }),
    ).toHaveFocus();
    expect(screen.getByRole('link', { name: 'Ir para a Academia OG' })).toHaveAttribute(
      'href',
      '/academia',
    );
    expect(screen.queryByText(/Internal detail/)).not.toBeInTheDocument();
  });
});
