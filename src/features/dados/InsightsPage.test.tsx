import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';

import academyCoursesDefault from '../../../contracts/data/v1/insights-academy-courses.default.json';
import academyLiveDefault from '../../../contracts/data/v1/insights-academy-live.default.json';
import academyDefault from '../../../contracts/data/v1/insights-academy.default.json';
import activityDefault from '../../../contracts/data/v1/insights-activity.default.json';
import communityDefault from '../../../contracts/data/v1/insights-community.default.json';
import diariesDefault from '../../../contracts/data/v1/insights-diaries.default.json';
import journeyDefault from '../../../contracts/data/v1/insights-journey.default.json';
import moderationDefault from '../../../contracts/data/v1/insights-moderation.default.json';
import { type DataScenario, dataHandlers } from '../../mocks/dataHandlers';
import { recordRequests } from '../../test/authMocks';
import { expectFocusedPageTitle } from '../../test/pageTitle';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
// Loaded up front, so the routes' lazy imports resolve at once.
import './InsightsPage';
import './SaudePage';

const tile = (name: string) => screen.getByRole('region', { name });

async function openInsights(path = '/dados/insights') {
  const user = userEvent.setup();
  const rendered = renderRoute(path, { session: 'admin' });
  await expectFocusedPageTitle('Dados: insights');
  await within(tile('Comunidade')).findByText('Membros ativos');
  await within(tile('Jornada')).findByRole('list', { name: 'Marcos da jornada' });
  await within(tile('Diários')).findByText('Conversa');
  await within(tile('Aulas ao vivo')).findByRole('list', { name: 'Entradas por aula' });
  await within(tile('Moderação')).findByRole('list', { name: 'Ações da equipe' });
  await within(tile('Membros ativos')).findByText('Em risco');
  await within(tile('Retenção por semana de entrada')).findByRole('table');
  await within(tile('Academia ao vivo')).findByRole('list', { name: 'Aulas por professor' });
  await within(tile('Academia gravada')).findByRole('list', { name: 'Conclusão por curso' });
  return { ...rendered, user };
}

function useData(data: DataScenario) {
  server.use(...dataHandlers({ data }));
}

function answer(path: string, body: object) {
  server.use(http.get(path, () => HttpResponse.json(body)));
}

describe('/dados/insights', () => {
  it('shows the community, the journey, active members, retention, the diaries, strains, highlights, classes and moderation over 30 days', async () => {
    const requests = recordRequests('/admin/data/insights/*');
    await openInsights();

    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
      'Comunidade',
      'Jornada',
      'Membros ativos',
      'Retenção por semana de entrada',
      'Diários',
      'Ritmo da semana',
      'Genéticas',
      'Destaques',
      'Aulas ao vivo',
      'Moderação',
      'Academia ao vivo',
      'Academia gravada',
    ]);
    expect(requests.map((request) => new URL(request.url).search)).toEqual(Array(9).fill('?range=30d'));

    const community = tile('Comunidade');
    expect(within(community).getByText('78')).toBeInTheDocument();
    expect(within(community).getByText('14 novos nos últimos 30 dias · 6 inativos')).toBeInTheDocument();
    expect(within(community).getByText('412 logins · 73,06 % com «Manter conectado»')).toBeInTheDocument();
    expect(within(community).getByText('Versão 3, de 08/12/2026')).toBeInTheDocument();
    const [, , , crosser] = within(within(community).getByRole('list', { name: 'Níveis' })).getAllByRole('listitem');
    expect(crosser).toHaveTextContent('Crossermenos de 5');
    expect(within(within(community).getByRole('list', { name: 'Sessões encerradas' })).getAllByRole('listitem')[0]).toHaveTextContent(
      'Expirou188',
    );

    const journey = tile('Jornada');
    expect(within(journey).getByText('14 contas novas nos últimos 30 dias.')).toBeInTheDocument();
    expect(within(within(journey).getByRole('list')).getAllByRole('listitem')[0]).toHaveTextContent('Primeiro login13 · 92,86 %');
    expect(within(journey).getByText('Do cadastro ao primeiro login: mediana de 5,5 h.')).toBeInTheDocument();
    expect(within(within(journey).getByRole('list')).getAllByRole('listitem').at(-1)).toHaveTextContent('Voltou na 2ª semana3 · 21,43 %');

    const activity = tile('Membros ativos');
    expect(within(activity).getByText('abriram o app').previousElementSibling).toHaveTextContent('63');
    expect(within(activity).getAllByText('pessoas diferentes')[1]?.previousElementSibling).toHaveTextContent('161');
    expect(within(activity).getByText('29,19 %')).toBeInTheDocument();
    expect(within(activity).getByText('17')).toBeInTheDocument();
    expect(within(activity).getByRole('table', { name: 'Membros ativos por dia', hidden: true })).toBeInTheDocument();
    expect(
      within(within(activity).getByRole('list', { name: 'Conteúdo visto no período' }))
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Diários2.140 visitas · 132 pessoas', 'Aulas ao vivo86 visitas · 54 pessoas']);

    const retention = tile('Retenção por semana de entrada');
    const rows = within(retention).getAllByRole('row');
    expect(within(rows[0] ?? retention).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      'Semana',
      'Contas',
      'S0',
      'S1',
      'S2',
      'S3',
    ]);
    expect(rows[1]).toHaveTextContent('09/11menos de 5');
    expect(rows[2]).toHaveTextContent('16/119100 %78 %56 %44 %');
    expect(rows[5]).toHaveTextContent('07/12888 %');

    const diaries = tile('Diários');
    expect(within(diaries).getByText('43,56 %')).toBeInTheDocument();
    expect(within(diaries).getByText('186 caracteres por mensagem')).toBeInTheDocument();
    expect(within(diaries).getByRole('table', { name: 'Mensagens por dia', hidden: true })).toBeInTheDocument();

    expect(within(tile('Ritmo da semana')).getByText(/^Pico: /)).toBeInTheDocument();
    expect(within(tile('Genéticas')).getByText('58 genéticas diferentes nos diários.')).toBeInTheDocument();
    expect(within(within(tile('Genéticas')).getByRole('list')).getAllByRole('listitem')[0]).toHaveTextContent('Gelato 4114 diários');

    const highlights = tile('Destaques');
    const writers = within(within(highlights).getByRole('list', { name: 'Quem mais escreve' })).getAllByRole('listitem');
    expect(writers.map((writer) => writer.textContent)).toContain('sem @apelido15 mensagens');
    const [, , unnamed] = within(within(highlights).getByRole('list', { name: 'Diários mais lidos' })).getAllByRole('listitem');
    expect(unnamed).toHaveTextContent('Primeiro cultivo17 leitoresde alguém sem @apelido');

    const academy = tile('Aulas ao vivo');
    expect(within(academy).getByText('2 aulas marcadas para os próximos dias.')).toBeInTheDocument();
    expect(within(within(academy).getByRole('list', { name: 'Entradas por aula' })).getAllByRole('listitem')[0]).toHaveTextContent(
      'Rega e EC41 de 60 · 68,33 %',
    );
    expect(within(within(academy).getByRole('list', { name: 'Quando entram' })).getAllByRole('listitem')[1]).toHaveTextContent(
      'Nos 5 primeiros minutos38 entradas',
    );

    const moderation = tile('Moderação');
    expect(moderation).toHaveClass('bg-tile-gold');
    expect(within(moderation).getByText(/9 denúncias sobre 7 mensagens \(55,21 por mil mensagens\)\./)).toBeInTheDocument();
    expect(within(moderation).getByText('Tempo até resolver: mediana de 5,2 h.')).toBeInTheDocument();
    expect(within(moderation).getByText(/2 ignoradas, 3 mensagens excluídas e 1 suspensão\. Autores reincidentes: 1\./)).toBeInTheDocument();
    expect(within(moderation).getByText('Contas criadas')).toBeInTheDocument();

    const live = tile('Academia ao vivo');
    const stat = (name: string) => within(live).getByText(name, { selector: 'dt' }).parentElement;
    expect(stat('Aulas')).toHaveTextContent('Aulas6com a sala aberta');
    expect(stat('Pessoas')).toHaveTextContent('Pessoas41contas diferentes');
    expect(stat('Pessoas-hora')).toHaveTextContent('Pessoas-hora212,5de presença medida');
    expect(stat('Tempo médio')).toHaveTextContent('Tempo médio64 minde uma pessoa numa aula');
    expect(stat('Pico')).toHaveTextContent('Pico28pessoas ao mesmo tempo');
    expect(stat('Câmera')).toHaveTextContent('Câmera17pessoas abriram');
    expect(stat('Tela')).toHaveTextContent('Tela6pessoas compartilharam');
    const [ana, leo] = within(within(live).getByRole('list', { name: 'Aulas por professor' })).getAllByRole('listitem');
    expect(ana).toHaveTextContent('@prof_ana4 aulas');
    expect(leo).toHaveTextContent('@mestre_leo2 aulas');

    const recorded = tile('Academia gravada');
    expect(recorded).toHaveClass('bg-tile-deep-green');
    expect(within(recorded).getByText('Gravado · fica salvo')).toBeInTheDocument();
    const items = (name: string) =>
      within(within(recorded).getByRole('list', { name })).getAllByRole('listitem').map((item) => item.textContent);
    expect(items('Conclusão por curso')).toEqual([
      'Fundamentos da Cannabis12 de 34 · 35 %Guia do Cultivador',
      'Técnicas de Cultivo4 de 21 · 19 %Guia do Cultivador',
      'Genética0 de 0 · —Sem trilha',
    ]);
    const [first] = within(within(recorded).getByRole('list', { name: 'Aulas mais vistas' })).getAllByRole('listitem');
    expect(first).toHaveTextContent('1.1 História da cannabis34 pessoas · 82 % concluíramFundamentos da Cannabis');
    expect(
      within(recorded).getByRole('img', {
        name: 'Onde pararam em 1.1 História da cannabis: 2 antes de 25 %, 1 de 25 a 50 %, 2 de 50 a 75 %, 1 com 75 % ou mais',
      }),
    ).toBeInTheDocument();
    expect(items('Pessoas por trilha')).toEqual(['Guia do Cultivador38 começaramNovato · 3 terminaram']);
    expect(items('Aulas publicadas por professor')).toEqual(['@prof_ana6 aulas', 'sem @apelido1 aula']);
    expect(await screen.findByText('Atualizado às 12:00')).toBeInTheDocument();
  });

  it('reads another period from the buttons, keeps it in the address, and reads again with «Atualizar»', async () => {
    const community = recordRequests('/admin/data/insights/community');
    const { user, router } = await openInsights('/dados/insights?periodo=7d');

    expect(screen.getByRole('button', { name: '7 dias' })).toHaveAttribute('aria-pressed', 'true');
    expect(new URL(community[0]?.url ?? '').search).toBe('?range=7d');

    await user.click(screen.getByRole('button', { name: '90 dias' }));
    await waitFor(() => {
      expect(community.map((request) => new URL(request.url).search)).toContain('?range=90d');
    });
    expect(router.state.location.search).toBe('?periodo=90d');

    const before = community.length;
    await user.click(screen.getByRole('button', { name: 'Atualizar' }));
    await waitFor(() => {
      expect(community.length).toBeGreaterThan(before);
    });
  });

  it('shows the hovered hour of the week', async () => {
    await openInsights();
    const rhythm = tile('Ritmo da semana');
    const cells = rhythm.querySelectorAll('[data-cell]');

    expect(cells).toHaveLength(168);
    const tuesdayNine = cells[24 + 21];
    if (tuesdayNine === undefined) {
      throw new Error('no cell');
    }
    fireEvent.mouseEnter(tuesdayNine);
    expect(within(rhythm).getByText(/^Ter 21h · \d+ mensagens$/)).toBeInTheDocument();
    fireEvent.mouseLeave(tuesdayNine.parentElement?.parentElement ?? tuesdayNine);
    expect(within(rhythm).queryByText(/^Ter 21h · /)).not.toBeInTheDocument();
  });

  it('says so when the period had nothing, and hides a journey of fewer than five accounts', async () => {
    useData('empty');
    renderRoute('/dados/insights?periodo=7d', { session: 'admin' });

    const journey = await screen.findByRole('region', { name: 'Jornada' });
    expect(
      await within(journey).findByText('Com menos de 5 contas novas, a jornada fica oculta para que ninguém seja identificado.'),
    ).toBeInTheDocument();
    expect(within(journey).getByText('3 contas novas nos últimos 7 dias.')).toBeInTheDocument();
    expect(await within(tile('Ritmo da semana')).findByText('Nenhuma mensagem no período.')).toBeInTheDocument();
    expect(within(tile('Genéticas')).getByText('Nenhuma genética nos diários ainda.')).toBeInTheDocument();
    expect(within(tile('Destaques')).getByText('Ninguém escreveu no período.')).toBeInTheDocument();
    expect(within(tile('Destaques')).getByText('Nenhum diário lido por outras pessoas ainda.')).toBeInTheDocument();
    expect(within(tile('Diários')).getByText('0 com diário fixado')).toBeInTheDocument();
    expect(await within(tile('Aulas ao vivo')).findByText('Nenhuma aula ao vivo aconteceu no período.')).toBeInTheDocument();
    expect(within(tile('Aulas ao vivo')).getByText('0 aulas marcadas para os próximos dias.')).toBeInTheDocument();
    expect(within(tile('Aulas ao vivo')).queryByRole('list', { name: 'Quando entram' })).not.toBeInTheDocument();
    expect(await within(tile('Retenção por semana de entrada')).findByText('Nenhuma conta nova no período.')).toBeInTheDocument();
    const activity = tile('Membros ativos');
    expect(await within(activity).findByText('vinham antes e sumiram há 14 dias')).toBeInTheDocument();
    expect(within(activity).getByText('—')).toBeInTheDocument();
    expect(within(within(activity).getByRole('list', { name: 'Conteúdo visto no período' })).getAllByRole('listitem')[0]).toHaveTextContent(
      'Diários0 visitas · menos de 5 pessoas',
    );

    const moderation = await screen.findByRole('region', { name: 'Moderação' });
    expect(await within(moderation).findByText('Nenhuma no período.')).toBeInTheDocument();
    expect(moderation).toHaveClass('bg-forest-green');
    expect(within(moderation).getByText('Nenhuma denúncia resolvida no período.')).toBeInTheDocument();
    expect(within(moderation).getByText('0 denúncias sobre 0 mensagens.')).toBeInTheDocument();

    const community = tile('Comunidade');
    expect(await within(community).findByText('Nenhuma versão publicada')).toBeInTheDocument();
    expect(within(community).getByText('Nenhuma no período.')).toBeInTheDocument();

    const live = tile('Academia ao vivo');
    const [teacher] = within(await within(live).findByRole('list', { name: 'Aulas por professor' })).getAllByRole('listitem');
    expect(teacher).toHaveTextContent('sem @apelido1 aula');
    expect(within(live).getByText('Câmera', { selector: 'dt' }).parentElement).toHaveTextContent('Câmeramenos de 5pessoas abriram');
    expect(within(live).getByText('Tela', { selector: 'dt' }).parentElement).toHaveTextContent('Telamenos de 5pessoas compartilharam');

    const recorded = tile('Academia gravada');
    expect(await within(recorded).findByText('Nenhum curso publicado.')).toBeInTheDocument();
    expect(within(recorded).getByText('Nenhuma aula gravada foi aberta no período.')).toBeInTheDocument();
    expect(within(recorded).getByText('Nenhuma trilha publicada.')).toBeInTheDocument();
    expect(within(recorded).getByText('Nenhuma aula publicada no período.')).toBeInTheDocument();
  });

  it('reads a lesson of one viewer, with no stop in a quarter, and a track with no level', async () => {
    const courses = academyCoursesDefault.body.academyCourses;
    answer('/admin/data/insights/academy-courses', {
      academyCourses: {
        ...courses,
        lessons: [{ title: 'Só uma', course: 'Genética', viewers: 1, completedPercent: 0, stops: [1, 0, 0, 0] }],
        tracks: [{ title: 'Avulsa', level: null, started: 0, finished: 0 }],
      },
    });
    renderRoute('/dados/insights', { session: 'admin' });

    const recorded = await screen.findByRole('region', { name: 'Academia gravada' });
    expect(await within(recorded).findByText('1 pessoa · 0 % concluíram')).toBeInTheDocument();
    expect(
      within(recorded).getByRole('img', {
        name: 'Onde pararam em Só uma: 1 antes de 25 %, 0 de 25 a 50 %, 0 de 50 a 75 %, 0 com 75 % ou mais',
      }),
    ).toBeInTheDocument();
    expect(within(recorded).getByText('Sem nível · 0 terminaram')).toBeInTheDocument();
  });

  it('says so when no live class of the Academia opened in the period', async () => {
    answer('/admin/data/insights/academy-live', {
      academyLive: {
        ...academyLiveDefault.body.academyLive,
        classes: 0,
        people: 0,
        personHours: 0,
        averageMinutes: null,
        peak: 0,
        openedCamera: null,
        sharedScreen: null,
        teachers: [],
      },
    });
    renderRoute('/dados/insights', { session: 'admin' });

    const live = await screen.findByRole('region', { name: 'Academia ao vivo' });
    expect(await within(live).findByText('Nenhuma aula ao vivo abriu no período.')).toBeInTheDocument();
    expect(within(live).getByText('Tempo médio', { selector: 'dt' }).parentElement).toHaveTextContent('Tempo médio—');
  });

  it('reads singulars and a journey that has not signed in yet', async () => {
    const journey = journeyDefault.body.journey;
    const academy = academyDefault.body.academy;
    const moderation = moderationDefault.body.moderation;
    const diaries = diariesDefault.body.diaries;
    answer('/admin/data/insights/journey', { journey: { ...journey, accounts: 1, medianHoursToFirstSignIn: null } });
    answer('/admin/data/insights/academy', {
      academy: {
        ...academy,
        upcoming: 1,
        classes: [{ title: 'Sem vagas', startsAt: academy.generatedAt, eligible: 0, joined: 0 }],
        joinTiming: [{ window: 'later', joins: 1 }],
      },
    });
    const activity = activityDefault.body.activity;
    answer('/admin/data/insights/activity', {
      activity: { ...activity, perDay: [], views: [{ kind: 'pdf', views: 1, members: null }] },
    });
    answer('/admin/data/insights/moderation', {
      moderation: { ...moderation, open: 1, outcomes: { ignored: 1, messageDeleted: 1, authorSuspended: 0 } },
    });
    answer('/admin/data/insights/diaries', {
      diaries: {
        ...diaries,
        heatmap: [{ weekday: 2, hour: 9, messages: 1 }],
        strains: { distinct: 1, top: [{ name: 'Gelato 41', diaries: 1 }] },
        topWriters: [{ nickname: 'ana', messages: 1 }],
        mostRead: [{ title: 'Varanda', ownerNickname: 'ana', readers: 1 }],
      },
    });
    answer('/admin/data/insights/community', { community: communityDefault.body.community });
    renderRoute('/dados/insights', { session: 'admin' });

    expect(await within(await screen.findByRole('region', { name: 'Jornada' })).findByText('1 conta nova nos últimos 30 dias.')).toBeInTheDocument();
    expect(within(tile('Jornada')).getByText('Nenhuma conta nova entrou ainda.')).toBeInTheDocument();
    expect(await within(tile('Aulas ao vivo')).findByText('1 aula marcada para os próximos dias.')).toBeInTheDocument();
    expect(within(tile('Aulas ao vivo')).getByRole('list', { name: 'Entradas por aula' })).toHaveTextContent('Sem vagas0 de 0 · —');
    expect(within(tile('Aulas ao vivo')).getByRole('list', { name: 'Quando entram' })).toHaveTextContent('Depois de 30 minutos1 entrada');
    expect(await within(tile('Membros ativos')).findByRole('list', { name: 'Conteúdo visto no período' })).toHaveTextContent(
      'PDFs1 visita · menos de 5 pessoas',
    );
    expect(await within(tile('Moderação')).findByText('1 denúncia aberta')).toBeInTheDocument();
    expect(within(tile('Moderação')).getByText(/1 ignorada, 1 mensagem excluída e 0 suspensões\./)).toBeInTheDocument();
    expect(await within(tile('Ritmo da semana')).findByText('Pico: Ter 9h, com 1 mensagem.')).toBeInTheDocument();
    expect(within(tile('Genéticas')).getByRole('listitem')).toHaveTextContent('Gelato 411 diário');
    expect(within(tile('Destaques')).getByRole('list', { name: 'Quem mais escreve' })).toHaveTextContent('@ana1 mensagem');
    expect(within(tile('Destaques')).getByRole('list', { name: 'Diários mais lidos' })).toHaveTextContent('Varanda1 leitorde @ana');
  });

  it('offers «Tentar novamente» when the database fails', async () => {
    useData('error');
    renderRoute('/dados/insights', { session: 'admin' });

    expect(await within(await screen.findByRole('region', { name: 'Comunidade' })).findByRole('alert')).toHaveTextContent(
      'Os dados não responderam agora.',
    );
  });
});
