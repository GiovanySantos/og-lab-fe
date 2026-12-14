import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { academyHandlers } from '../../mocks/academyHandlers';
import { setCompletion, publishedLesson } from '../../mocks/coursesStore';
import { makeMockTeacher } from '../../mocks/mockDirectory';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { testUser } from '../../test/testAuthClient';

const fundamentos = '0b6f5a52-5f0e-4a53-9d3c-2f1f6f7a1c01';
const tile = (name: string) => screen.getByRole('region', { name });

describe('AcademiaPage', () => {
  it('has its h1 for screen readers only, and its tiles in order', async () => {
    renderRoute('/academia');
    await screen.findByRole('list', { name: 'Cursos' });

    expect(screen.getByRole('heading', { level: 1, name: 'Academia OG' })).toHaveClass('sr-only');
    expect(document.title).toBe('Academia OG · OGLAB');
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
      'Cursos',
      'Continue de onde parou',
      'Aulas ao vivo',
    ]);
  });

  it('leads to the agenda only who may schedule live classes', async () => {
    renderRoute('/academia');
    await screen.findByRole('list', { name: 'Aulas ao vivo' });
    expect(within(tile('Aulas ao vivo')).queryByRole('link', { name: 'Agenda' })).not.toBeInTheDocument();
    cleanup();

    makeMockTeacher(testUser.id);
    renderRoute('/academia');
    const agenda = await screen.findByRole('link', { name: 'Agenda' });
    expect(tile('Aulas ao vivo')).toContainElement(agenda);
    expect(agenda).toHaveAttribute('href', '/academia/agenda');
  });

  it('lists each published course with its state, its lessons and its progress, leading to its page', async () => {
    renderRoute('/academia');
    const rows = within(await screen.findByRole('list', { name: 'Cursos' })).getAllByRole('link');

    expect(rows).toHaveLength(3);
    const row = within(tile('Cursos')).getByRole('link', { name: /^Fundamentos OG/ });
    expect(row).toHaveAttribute('href', `/academia/cursos/${fundamentos}`);
    expect(row).toHaveTextContent('Em andamento');
    expect(row).toHaveTextContent('8 aulas · 4 concluídas');
    expect(within(row).getByRole('progressbar', { name: 'Progresso de Fundamentos OG' })).toHaveAttribute(
      'aria-valuenow',
      '50',
    );
  });

  it('goes on with the lesson left halfway', async () => {
    renderRoute('/academia');
    const card = within(await screen.findByRole('region', { name: 'Continue de onde parou' }));

    expect(card.getByText('Análise de resultados')).toBeInTheDocument();
    expect(card.getByText('Fundamentos OG · Aula 5 de 8 · Parou em 06:12')).toBeInTheDocument();
    expect(card.getByRole('link', { name: 'Continuar aula' })).toHaveAttribute(
      'href',
      `/academia/cursos/${fundamentos}/aulas/1a000005-1111-4111-8111-000000000005`,
    );
  });

  it('offers the next lesson after one completed', async () => {
    const lesson = publishedLesson('1a000005-1111-4111-8111-000000000005');
    if (lesson !== null) {
      setCompletion(testUser.id, lesson, true);
    }
    renderRoute('/academia');
    const card = within(await screen.findByRole('region', { name: 'Continue de onde parou' }));

    expect(card.getByText('Fundamentos OG · Aula 6 de 8 · Não iniciada')).toBeInTheDocument();
    expect(card.getByRole('link', { name: 'Começar aula' })).toBeInTheDocument();
  });

  it('leads each live class to its page, the one on air first marked', async () => {
    renderRoute('/academia');
    const rows = within(await screen.findByRole('list', { name: 'Aulas ao vivo' })).getAllByRole('link');

    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent('Ao vivo');
    expect(rows[1]).toHaveTextContent('Agendada');
    expect(rows[0]).toHaveAttribute('href', expect.stringMatching(/^\/academia\/aula-ao-vivo\/lvc_/));
  });

  it('says so when there is no course and no live class, with nothing to continue', async () => {
    server.use(...academyHandlers({ courses: 'empty', liveClasses: 'empty' }));
    renderRoute('/academia');

    expect(await screen.findByText('Nenhum curso disponível no momento.')).toBeInTheDocument();
    expect(await screen.findByText('Nenhuma aula ao vivo disponível no momento.')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Continue de onde parou' })).not.toBeInTheDocument();
  });

  it('lets one tile fail while the other works, and tries again on its own', async () => {
    const user = userEvent.setup();
    server.use(...academyHandlers({ courses: 'error', liveClasses: 'default' }));
    renderRoute('/academia');

    expect(await within(tile('Cursos')).findByRole('alert')).toHaveTextContent('Não foi possível carregar os cursos.');
    expect(await screen.findByRole('list', { name: 'Aulas ao vivo' })).toBeInTheDocument();

    server.use(...academyHandlers({ courses: 'default', liveClasses: 'default' }));
    await user.click(within(tile('Cursos')).getByRole('button', { name: 'Tentar novamente' }));

    expect(await screen.findByRole('list', { name: 'Cursos' })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 2, name: 'Cursos' })).toHaveFocus();
    });
  });
});
