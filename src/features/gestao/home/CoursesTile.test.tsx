import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { academyHandlers } from '../../../mocks/academyHandlers';
import { renderRoute } from '../../../test/renderRoute';
import { server } from '../../../test/server';
// Loaded up front, so the lazy route resolves at once.
import '../GestaoHomePage';

const courses = async () => within(await screen.findByRole('region', { name: 'Cursos' }));

describe('the «Cursos» tile of /gestao', () => {
  it('counts the courses and leads to them', async () => {
    renderRoute('/gestao', { session: 'admin' });
    const tile = await courses();

    expect(await tile.findByText('3 publicados · 1 rascunho')).toBeInTheDocument();
    expect(tile.getByRole('link', { name: 'Gerenciar cursos' })).toHaveAttribute('href', '/gestao/cursos');
  });

  it('counts none when there is no course', async () => {
    server.use(...academyHandlers({ courses: 'empty', liveClasses: 'default' }));
    renderRoute('/gestao', { session: 'admin' });

    expect(await (await courses()).findByText('0 publicados · 0 rascunhos')).toBeInTheDocument();
  });

  it('tries again after a failure, still leading to the page', async () => {
    const user = userEvent.setup();
    server.use(...academyHandlers({ courses: 'error', liveClasses: 'default' }));
    renderRoute('/gestao', { session: 'admin' });
    const tile = await courses();

    expect(await tile.findByText('Não foi possível carregar os cursos.')).toBeInTheDocument();
    expect(tile.getByRole('link', { name: 'Gerenciar cursos' })).toBeInTheDocument();
    server.use(...academyHandlers({ courses: 'default', liveClasses: 'default' }));
    await user.click(tile.getByRole('button', { name: 'Tentar novamente' }));

    expect(await tile.findByText('3 publicados · 1 rascunho')).toBeInTheDocument();
  });
});
