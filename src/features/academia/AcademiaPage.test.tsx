import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import liveNow from '../../../contracts/academy-live/v1/live.now.json';
import tracksDefault from '../../../contracts/academy/v1/tracks.default.json';
import { type AcademyScenarios, academyHandlers } from '../../mocks/academyHandlers';
import { renderAcademiaRoute, renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { academyPaths } from './api/academyQueries';

function useScenarios(scenarios: Partial<AcademyScenarios>) {
  server.use(...academyHandlers({ courses: 'default', liveClasses: 'default', ...scenarios }));
}

const tile = (name: string) => screen.getByRole('region', { name });

describe('AcademiaPage, the entrance', () => {
  beforeEach(() => {
    // Tuesday, 5 January 2027, 12:00 in Brasília: the next class (Thursday the 7th) is two days away.
    vi.useFakeTimers({ toFake: ['Date'], shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2027-01-05T15:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('names the page for screen readers and shows both sides, recorded and live', async () => {
    renderAcademiaRoute('/academia');

    expect(screen.getByRole('heading', { level: 1, name: 'Academia OG' })).toBeInTheDocument();
    expect(within(tile('Cursos')).getByText('Gravado · fica salvo')).toBeInTheDocument();
    expect(within(tile('Salas')).getByText('Ao vivo · não fica gravado')).toBeInTheDocument();
    expect(await within(tile('Cursos')).findByText('8 de 21')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
      'Cursos',
      'Continuar de onde parou',
      'Trilhas',
      'Salas',
      'Agenda ao vivo',
    ]);
  });

  it('leads to the lesson to continue, with its progress', async () => {
    renderAcademiaRoute('/academia');

    const continueTile = tile('Continuar de onde parou');
    const link = await within(continueTile).findByRole('link', { name: 'Continuar aula' });

    expect(link).toHaveAttribute('href', `/academia/aulas/${tracksDefault.body.continue.lessonId}`);
    expect(within(continueTile).getByText('3.3 Treinamento de plantas')).toBeInTheDocument();
    expect(within(continueTile).getByText('Técnicas de Cultivo · Módulo 2 · com @prof_ana')).toBeInTheDocument();
    expect(within(continueTile).getByText('7 de 18 min')).toBeInTheDocument();
    expect(within(continueTile).getByRole('progressbar', { name: 'Progresso de 3.3 Treinamento de plantas' })).toHaveAttribute(
      'aria-valuenow',
      '39',
    );
  });

  it('lists three tracks: open ones lead to their next course, a locked one says the XP it needs', async () => {
    renderAcademiaRoute('/academia');

    const tracks = tile('Trilhas');
    const rows = await within(tracks).findAllByRole('listitem');

    expect(rows).toHaveLength(3);
    expect(within(tracks).getByText('Seu nível: Novato · 64 XP')).toBeInTheDocument();
    expect(within(rows[0] ?? tracks).getByRole('link')).toHaveAttribute(
      'href',
      `/academia/cursos/${tracksDefault.body.tracks[0]?.courses[1]?.id ?? ''}`,
    );
    expect(within(rows[0] ?? tracks).getByText(', sua trilha atual')).toBeInTheDocument();
    expect(within(rows[1] ?? tracks).getByText('Livre')).toBeInTheDocument();
    expect(within(rows[1] ?? tracks).getByText('3 cursos para qualquer nível')).toBeInTheDocument();
    expect(within(rows[2] ?? tracks).queryByRole('link')).toBeNull();
    expect(rows[2]).toHaveTextContent('Faltam 36 XP para abrir');
  });

  it('keeps a track with no course as a row that leads nowhere', async () => {
    const [guia] = tracksDefault.body.tracks;
    server.use(
      http.get(academyPaths.tracks, () =>
        HttpResponse.json({ ...tracksDefault.body, continue: null, tracks: [{ ...guia, courses: [] }] }),
      ),
    );
    renderAcademiaRoute('/academia');

    const rows = await within(tile('Trilhas')).findAllByRole('listitem');

    expect(within(rows[0] ?? document.body).queryByRole('link')).toBeNull();
    expect(rows[0]).toHaveTextContent('0 de 0 aulas');
  });

  describe('the live side', () => {
    it('1a: the room open now, who is in it, and the classes after it', async () => {
      server.use(
        http.get(academyPaths.live, () =>
          HttpResponse.json({ ...liveNow.body, now: { ...liveNow.body.now, startedAt: '2027-01-04T22:00:00Z' } }),
        ),
      );
      renderAcademiaRoute('/academia');

      const rooms = tile('Salas');
      const enter = await within(rooms).findByRole('link', { name: 'Entrar na sala' });

      expect(enter).toHaveAttribute('href', '/academia/ao-vivo/lc-3f9a1c2b7d4e');
      expect(enter).toHaveAccessibleDescription('Plantão de dúvidas: Floração');
      expect(within(rooms).getByText('AO VIVO AGORA')).toBeInTheDocument();
      expect(within(rooms).getByText('começou às 19h')).toBeInTheDocument();
      expect(within(rooms).getByText('@prof_ana e mais 17 na sala')).toBeInTheDocument();
      expect(within(rooms).queryByRole('link', { name: 'Agendar aula' })).toBeNull();
      expect(within(tile('Cursos')).queryByRole('link', { name: 'Enviar aula' })).toBeNull();

      const agenda = within(tile('Agenda ao vivo')).getAllByRole('listitem');
      expect(agenda).toHaveLength(3);
      expect(agenda[0]).toHaveTextContent('SÁB09Secagem e cura sem mofoSáb, 09/01 às 15h, 15h · 2h · @mestre_leoLembrete ativo');
    });

    it('1a: a room open before its class starts says when it starts', async () => {
      renderAcademiaRoute('/academia');

      const rooms = tile('Salas');
      await within(rooms).findByRole('link', { name: 'Entrar na sala' });

      expect(within(rooms).getByText('SALA ABERTA')).toBeInTheDocument();
      expect(within(rooms).getByText('começa às 19h')).toBeInTheDocument();
      expect(within(rooms).queryByText('AO VIVO AGORA')).toBeNull();
    });

    it('1a: puts «Salas» first on a phone, and only then', async () => {
      renderAcademiaRoute('/academia');

      await within(tile('Salas')).findByRole('link', { name: 'Entrar na sala' });
      expect(tile('Salas')).toHaveClass('max-md:-order-1');
    });

    it('1a: says only the host when nobody else is in the room', async () => {
      server.use(
        http.get(academyPaths.live, () => HttpResponse.json({ ...liveNow.body, now: { ...liveNow.body.now, people: 1 } })),
      );
      renderAcademiaRoute('/academia');

      expect(await within(tile('Salas')).findByText('@prof_ana na sala')).toBeInTheDocument();
    });

    it('1b: the next class, how far it is, and its reminder', async () => {
      useScenarios({ live: 'next' });
      const user = userEvent.setup();
      renderAcademiaRoute('/academia');

      const rooms = tile('Salas');
      expect(await within(rooms).findByText('Nenhuma sala aberta agora. A próxima:')).toBeInTheDocument();
      expect(within(rooms).getByText('Qui, 07/01 às 19h · 1h30 · com @prof_ana')).toBeInTheDocument();
      expect(within(rooms).getByText('faltam 2 dias')).toBeInTheDocument();
      expect(within(rooms).getByText('até 30 pessoas')).toBeInTheDocument();
      expect(tile('Salas')).not.toHaveClass('max-md:-order-1');

      await user.click(within(rooms).getByRole('button', { name: 'Lembrar' }));
      expect(await within(rooms).findByRole('button', { name: 'Lembrete ativo' })).toBeInTheDocument();
      // A press while the first is on its way is ignored; the toast says it arrived.
      expect(await screen.findByText('Lembrete ativo: avisamos aqui no app quando a sala abrir.')).toBeInTheDocument();

      await user.click(within(rooms).getByRole('button', { name: 'Lembrete ativo' }));
      expect(await within(rooms).findByRole('button', { name: 'Lembrar' })).toBeInTheDocument();
      // The agenda leaves out the class the gold tile shows.
      expect(within(tile('Agenda ao vivo')).getAllByRole('listitem')).toHaveLength(3);
    });

    it('1b: with no class after the next, the agenda says so', async () => {
      server.use(
        http.get(academyPaths.live, () =>
          HttpResponse.json({ ...liveNow.body, now: null, upcoming: liveNow.body.upcoming.slice(0, 1) }),
        ),
      );
      renderAcademiaRoute('/academia');

      expect(await within(tile('Agenda ao vivo')).findByText('Nada mais marcado.')).toBeInTheDocument();
      expect(within(tile('Agenda ao vivo')).queryByRole('link')).toBeNull();
    });

    it('1c: nothing scheduled, «Me avise da próxima», and the way to Canais', async () => {
      useScenarios({ live: 'empty' });
      const user = userEvent.setup();
      renderAcademiaRoute('/academia');

      const rooms = tile('Salas');
      expect(await within(rooms).findByText('Nenhuma aula ao vivo marcada')).toBeInTheDocument();
      expect(within(tile('Agenda ao vivo')).getByText('Agenda vazia.')).toBeInTheDocument();
      expect(within(tile('Agenda ao vivo')).getByRole('link', { name: 'Ir para Canais' })).toHaveAttribute('href', '/canais');

      await user.click(within(rooms).getByRole('button', { name: 'Me avise da próxima' }));
      expect(await within(rooms).findByRole('button', { name: 'Aviso da próxima ativo' })).toBeInTheDocument();
      expect(await screen.findByText('Combinado: avisamos aqui no app quando marcarem a próxima aula.')).toBeInTheDocument();

      await user.click(within(rooms).getByRole('button', { name: 'Aviso da próxima ativo' }));
      expect(await within(rooms).findByRole('button', { name: 'Me avise da próxima' })).toBeInTheDocument();
    });

    it('offers «Agendar aula» to whoever may schedule, in a dialog, and «Enviar aula» on the recorded side', async () => {
      server.use(http.get(academyPaths.live, () => HttpResponse.json({ ...liveNow.body, canSchedule: true })));
      const user = userEvent.setup();
      renderAcademiaRoute('/academia', { session: 'admin' });

      const schedule = await within(tile('Salas')).findByRole('button', { name: 'Agendar aula' });

      expect(within(tile('Cursos')).getByRole('link', { name: 'Enviar aula' })).toHaveAttribute('href', '/academia/enviar');

      await user.click(schedule);
      const dialog = await screen.findByRole('dialog', { name: 'Agendar aula ao vivo' });

      await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull();
      });
      expect(schedule).toHaveFocus();
    });

    it('fails on its own, with a way to try again, while the recorded side shows', async () => {
      useScenarios({ live: 'error' });
      const user = userEvent.setup();
      renderAcademiaRoute('/academia');

      const rooms = tile('Salas');
      expect(await within(rooms).findByText('Não foi possível carregar as aulas ao vivo.')).toBeInTheDocument();
      expect(within(tile('Agenda ao vivo')).getByText('Não foi possível carregar a agenda.')).toBeInTheDocument();
      expect(within(tile('Continuar de onde parou')).getByRole('link', { name: 'Continuar aula' })).toBeInTheDocument();

      useScenarios({ live: 'now' });
      await user.click(within(rooms).getByRole('button', { name: 'Tentar novamente' }));
      expect(await within(rooms).findByRole('link', { name: 'Entrar na sala' })).toBeInTheDocument();
    });
  });

  describe('the recorded side', () => {
    it('says so while it loads', () => {
      renderAcademiaRoute('/academia');

      expect(within(tile('Continuar de onde parou')).getByRole('status')).toHaveTextContent('Carregando a sua aula…');
      expect(within(tile('Trilhas')).getByRole('status')).toHaveTextContent('Carregando as trilhas…');
      expect(within(tile('Salas')).getByRole('status')).toHaveTextContent('Carregando as aulas ao vivo…');
    });

    it('with nothing started and no track, says what comes', async () => {
      useScenarios({ tracks: 'empty' });
      renderAcademiaRoute('/academia');

      expect(await within(tile('Continuar de onde parou')).findByText('Nenhuma aula começada.')).toBeInTheDocument();
      expect(within(tile('Trilhas')).getByText('Nenhuma trilha publicada.')).toBeInTheDocument();
      expect(within(tile('Trilhas')).getByText('Seu nível: Novato · 0 XP')).toBeInTheDocument();
      expect(within(tile('Cursos')).queryByText('aulas da sua trilha')).toBeNull();
    });

    it('shows a lesson with no teacher without «com»', async () => {
      server.use(
        http.get(academyPaths.tracks, () =>
          HttpResponse.json({ ...tracksDefault.body, continue: { ...tracksDefault.body.continue, teacher: null } }),
        ),
      );
      renderAcademiaRoute('/academia');

      expect(await within(tile('Continuar de onde parou')).findByText('Técnicas de Cultivo · Módulo 2')).toBeInTheDocument();
    });

    it('fails on its own, with a way to try again, while the live side shows', async () => {
      useScenarios({ tracks: 'error' });
      const user = userEvent.setup();
      renderAcademiaRoute('/academia');

      const continueTile = tile('Continuar de onde parou');
      expect(await within(continueTile).findByText('Não foi possível carregar os cursos.')).toBeInTheDocument();
      expect(within(tile('Trilhas')).getByText('Não foi possível carregar as trilhas.')).toBeInTheDocument();
      expect(await within(tile('Salas')).findByRole('link', { name: 'Entrar na sala' })).toBeInTheDocument();

      useScenarios({ tracks: 'default' });
      await user.click(within(continueTile).getByRole('button', { name: 'Tentar novamente' }));
      expect(await within(continueTile).findByRole('link', { name: 'Continuar aula' })).toBeInTheDocument();
    });
  });
});

describe('the Academia screens beyond the entrance', () => {
  it.each([
    ['/academia/cursos/9c2f6b10-4e7a-4b8c-9d01-2e3f4a5b6c03', 'Técnicas de Cultivo'],
    ['/academia/aulas/2f8a1c40-6d2e-4f3a-9b04-7c8d9e0f1a03', '3.3 Treinamento de plantas'],
  ])('%s is the recorded courses\' own screen', async (path, title) => {
    renderAcademiaRoute(path);

    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument();
    expect(screen.queryByText('Esta tela da Academia OG está em construção.')).not.toBeInTheDocument();
  });

  it('stay out of the published app', async () => {
    renderRoute('/academia/cursos/c1');

    expect(await screen.findByRole('heading', { level: 1 })).not.toHaveTextContent('Curso');
  });
});

describe('«Gestão › Academia»', () => {
  it('shows an admin the four tiles, none under construction', async () => {
    renderAcademiaRoute('/gestao/academia', { session: 'admin' });

    expect(await screen.findByRole('heading', { level: 1, name: 'Gestão › Academia' })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
        'Uso da Academia',
        'Agenda ao vivo',
        'Pedidos de vídeo',
        'Trilhas e cursos',
      ]);
    });
    // Every tile is in: the usage, the live agenda and the recorded courses' two.
    expect(screen.queryByText('Em construção.')).not.toBeInTheDocument();
  });

  it('is not found for a member who is not an admin', async () => {
    renderAcademiaRoute('/gestao/academia');

    expect(await screen.findByRole('heading', { level: 1 })).not.toHaveTextContent('Gestão › Academia');
  });
});
