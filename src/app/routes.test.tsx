import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderRoute } from '../test/renderRoute';

describe('app routes', () => {
  it('redirects / to /academia', async () => {
    const router = renderRoute('/');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Academia OG' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/academia');
  });

  it('offers a skip link to the main content', () => {
    renderRoute('/academia');

    expect(screen.getByRole('link', { name: 'Pular para o conteúdo' })).toHaveAttribute(
      'href',
      '#conteudo',
    );
    expect(screen.getByRole('main')).toHaveAttribute('id', 'conteudo');
  });

  it('shows a page in Portuguese for an unknown address', async () => {
    renderRoute('/endereco-inexistente');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Página não encontrada' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir para a Academia OG' })).toHaveAttribute(
      'href',
      '/academia',
    );
  });
});
