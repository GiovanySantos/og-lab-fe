import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderRoute } from '../../test/renderRoute';

describe('SignedInHomePage', () => {
  it('gives an admin the notice board’s «Novo aviso» and a member none', async () => {
    renderRoute('/', { session: 'admin' });

    expect(await screen.findByRole('button', { name: 'Novo aviso' })).toBeInTheDocument();
  });

  it('gives a member no «Novo aviso»', async () => {
    renderRoute('/');

    await screen.findByRole('button', { name: 'Ver todos' });
    expect(screen.queryByRole('button', { name: 'Novo aviso' })).not.toBeInTheDocument();
  });
});
