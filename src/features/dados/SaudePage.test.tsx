import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';

import academyDefault from '../../../contracts/data/v1/academy.default.json';
import storageDefault from '../../../contracts/data/v1/storage.default.json';
import usageDefault from '../../../contracts/data/v1/usage.default.json';
import voiceDefault from '../../../contracts/data/v1/voice.default.json';
import { type DataScenario, dataHandlers } from '../../mocks/dataHandlers';
import { recordRequests } from '../../test/authMocks';
import { expectFocusedPageTitle } from '../../test/pageTitle';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
// Loaded up front, so the routes' lazy imports resolve at once.
import './InsightsPage';
import './SaudePage';

const tile = (name: string) => screen.getByRole('region', { name });

async function openHealth(path = '/dados/saude') {
  const user = userEvent.setup();
  const rendered = renderRoute(path, { session: 'admin' });
  await expectFocusedPageTitle('Dados: saúde');
  await within(tile('Sinais vitais')).findByText('Latência p95');
  await within(tile('Sinais vitais')).findByText('Saturação');
  await within(tile('Rotas')).findByRole('table');
  await within(tile('Disponibilidade')).findByText('API');
  await within(tile('Erros')).findByRole('list', { name: 'Erros agrupados' });
  await within(tile('Erros')).findByRole('list', { name: 'Erros no navegador' });
  await within(tile('Plano gratuito hoje')).findByText('oglab-api');
  await within(tile('Imagens')).findByText('Armazenado');
  await within(tile('Canais e aulas ao vivo')).findByText('Faixa grátis do mês');
  await within(tile('Academia')).findByText('Pessoas-hora do mês');
  return { ...rendered, user };
}

function useData(data: DataScenario) {
  server.use(...dataHandlers({ data }));
}

describe('/dados/saude', () => {
  it('shows the golden signals, traffic, routes, availability and usage of production over 24 hours', async () => {
    await openHealth();

    expect(document.title).toBe('Saúde · Dados · OGLAB');
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
      'Sinais vitais',
      'Tráfego',
      'Academia',
      'Rotas',
      'Disponibilidade',
      'Erros',
      'Plano gratuito hoje',
      'Imagens',
      'Canais e aulas ao vivo',
    ]);
    expect(screen.getByRole('link', { name: 'Saúde' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: 'Produção' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '24 h' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(screen.getByRole('main')).getByRole('status', { name: '' })).toBeInTheDocument();

    const signals = tile('Sinais vitais');
    expect(within(signals).getByText('2/min')).toBeInTheDocument();
    expect(within(signals).getByText('2.880 requisições nas últimas 24 horas')).toBeInTheDocument();
    expect(within(signals).getByText('0,17 %')).toBeInTheDocument();
    expect(within(signals).getByText('210 ms')).toBeInTheDocument();
    expect(within(signals).getByText('3,1 %')).toBeInTheDocument();

    const traffic = tile('Tráfego');
    const requests = within(traffic).getByRole('table', { name: 'Requisições por intervalo' });
    // The period touches 25 hourly buckets; the fixture lists three of them.
    expect(within(requests).getAllByRole('row')).toHaveLength(26);
    expect(within(requests).getByRole('row', { name: '11:00 210' })).toBeInTheDocument();

    const routes = within(tile('Rotas')).getAllByRole('row');
    expect(routes[1]).toHaveTextContent('GET/access/me1.0200,7101270 ms');

    const availability = tile('Disponibilidade');
    expect(within(availability).getByText('99,31 %')).toBeInTheDocument();
    expect(within(availability).getByText(/1 intervalo teve falha\. Última falha: 11\/12\/2026 23:10\./)).toBeInTheDocument();
    expect(within(availability).getByText(/Nenhuma falha no período\./)).toBeInTheDocument();

    const errors = tile('Erros');
    expect(errors).toHaveClass('bg-tile-gold');
    const [deadline, bare] = within(within(errors).getByRole('list', { name: 'Erros agrupados' })).getAllByRole('listitem');
    expect(deadline).toHaveTextContent('DeadlineExceededError3 vezes');
    expect(deadline).toHaveTextContent('GET /diaries/:id/messages · última em 12/12/2026 11:20');
    expect(deadline).toHaveTextContent('readMessages@worker.js:4410 < DiaryService.messages@worker.js:3120');
    expect(bare).toHaveTextContent('Resposta 5xx sem exceção2 vezes');
    expect(within(errors).getByText('Últimas ocorrências (2)')).toBeInTheDocument();
    const [newest, older] = within(within(errors).getByRole('list', { name: 'Últimas ocorrências', hidden: true })).getAllByRole('listitem', {
      hidden: true,
    });
    expect(newest).toHaveTextContent('12/12/2026 11:20 · 503 · GET /diaries/:id/messages · DeadlineExceededError · id 8f1e2d3c4b5a6978-GRU · versão a1b2c3d4');
    expect(older).toHaveTextContent('12/12/2026 06:05 · 502 · POST /session · id 0a1b2c3d4e5f6071-GRU');
    expect(older).not.toHaveTextContent('versão');
    const [feed, rejection] = within(within(errors).getByRole('list', { name: 'Erros no navegador' })).getAllByRole('listitem');
    expect(feed).toHaveTextContent('TypeError4 vezes');
    expect(feed).toHaveTextContent('/diarios/:id · última em 12/12/2026 10:40');
    expect(feed).toHaveTextContent('renderFeed@index-B3k9x2.js:1 < DiaryFeed@index-B3k9x2.js:1');
    expect(rejection).toHaveTextContent('NonError (promessa rejeitada)1 vez');

    const usage = tile('Plano gratuito hoje');
    expect(within(usage).getByRole('progressbar', { name: 'Requisições dos Workers' })).toHaveAttribute('aria-valuenow', '3');
    expect(within(usage).getByRole('progressbar', { name: 'Requisições dos Durable Objects' })).toHaveAttribute(
      'aria-valuenow',
      '5',
    );
    expect(within(usage).getByText('5.200 de 100.000 (5,2 %)')).toBeInTheDocument();
    expect(within(usage).getByText('1.420 · 3 com erro')).toBeInTheDocument();
    expect(within(usage).getByText('A cota zera às 21:00 (00:00 UTC).')).toBeInTheDocument();

    const images = tile('Imagens');
    expect(images).toHaveClass('bg-tile-gold');
    expect(within(images).getByRole('progressbar', { name: 'Armazenado' })).toHaveAttribute('aria-valuenow', '12');
    expect(within(images).getByText('1,2 GB de 10 GB no mês')).toBeInTheDocument();
    expect(within(images).getByText('18.240 de 1.000.000 no mês')).toBeInTheDocument();
    expect(within(images).getByText('402.310 de 10.000.000 no mês')).toBeInTheDocument();
    expect(within(images).getByText('Bucket de produção').nextElementSibling).toHaveTextContent(
      '1 GB em 2.311 arquivos · 2 operações com falha nas últimas 24 horas',
    );
    expect(within(images).getByText('Envios nas últimas 24 horas').nextElementSibling).toHaveTextContent(
      '148 aceitos · 3 grandes demais, 1 inválidas, 0 acima do limite',
    );
    expect(within(images).getByText('Em dia: nenhum arquivo atrasado.')).toBeInTheDocument();
    expect(within(images).getByText('Os limites do mês voltam a zero em 31/12/2026 21:00.')).toBeInTheDocument();

    const voice = tile('Canais e aulas ao vivo');
    expect(voice).not.toHaveClass('bg-tile-gold');
    expect(within(voice).getByRole('progressbar', { name: 'Faixa grátis do mês' })).toHaveAttribute('aria-valuenow', '64');
    expect(within(voice).getByText('642 GB de 1.000 GB grátis no mês, somando os dois')).toBeInTheDocument();
    const [channels, academy] = within(within(voice).getByRole('list', { name: 'Uso por app' })).getAllByRole('listitem');
    expect(channels).toHaveTextContent('Canais412 GB · previsão 619,2 GB');
    expect(academy).toHaveTextContent('Academia230 GB · previsão 345,7 GB');
    expect(within(voice).getByText('Agora nos Canais: 2 salas, 50 pessoas, 8 microfones ligados.')).toBeInTheDocument();
    expect(within(voice).getByText('Previsão do mês: uns 964,9 GB, dentro da faixa grátis.')).toBeInTheDocument();
    expect(within(voice).queryByText(/Custo no mês/)).not.toBeInTheDocument();
    expect(within(voice).getByText('A faixa grátis volta a zero em 31/12/2026 21:00.')).toBeInTheDocument();

    const live = tile('Academia');
    expect(live).toHaveClass('bg-forest-green');
    expect(within(live).getByRole('img', { name: 'Pessoas-hora do mês: Produção: 410,5 usadas e 120 agendadas, de 720 pessoas-hora' })).toBeInTheDocument();
    expect(within(live).getByText('530,5 de 720 (73,68 %)')).toBeInTheDocument();
    expect(
      within(within(live).getByRole('list', { name: 'Pessoas-hora por situação' }))
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Usadas 410,5', 'Agendadas 120', 'Livres 189,5']);
    expect(within(live).getByText('GB por pessoa-hora:').parentElement).toHaveTextContent('GB por pessoa-hora: medido 1,08, estimativa 1,1');
    expect(within(live).getByText('Realtime da Academia: 455 GB no mês, nos dois ambientes.')).toBeInTheDocument();
    expect(within(live).queryByText(/teto/)).not.toBeInTheDocument();
    expect(within(live).getByText('Vídeos das aulas gravadas')).toBeInTheDocument();
    expect(within(live).getByText('2,5 GB de 6 GB (41,67 %)')).toBeInTheDocument();
    expect(within(live).getByRole('img', { name: 'Espaço dos vídeos: Produção: 2,5 GB usados de 6 GB' })).toBeInTheDocument();
    expect(within(live).getByText('4,6 h de aula guardadas')).toBeInTheDocument();
    expect(within(live).getByText('19 vídeos')).toBeInTheDocument();
    expect(await screen.findByText('Atualizado às 12:00')).toBeInTheDocument();
  });

  it('turns «Academia» gold from 80 % of the cap, used and scheduled together', async () => {
    const academy = academyDefault.body.academy;
    server.use(
      http.get('/admin/data/health/academy', () =>
        HttpResponse.json({ academy: { ...academy, personHours: { used: 456, scheduled: 120, free: 144, cap: 720 } } }),
      ),
    );
    await openHealth();

    const tileAcademy = tile('Academia');
    expect(tileAcademy).toHaveClass('bg-tile-gold');
    expect(within(tileAcademy).getByText('Perto do teto do mês.')).toBeInTheDocument();
    expect(tileAcademy.querySelector('[data-cap-mark]')).toBeNull();
  });

  it('marks the cap on the bar once used and scheduled pass it', async () => {
    const academy = academyDefault.body.academy;
    server.use(
      http.get('/admin/data/health/academy', () =>
        HttpResponse.json({ academy: { ...academy, personHours: { used: 700, scheduled: 100, free: 0, cap: 720 } } }),
      ),
    );
    await openHealth();

    const tileAcademy = tile('Academia');
    expect(tileAcademy).toHaveClass('bg-tile-gold');
    expect(within(tileAcademy).getByText('800 de 720 pessoas-hora: 80 acima do teto do mês.')).toBeInTheDocument();
    expect(within(tileAcademy).getByText('Passou do teto: uma aula nova só entra com a liberação de um superadmin.')).toBeInTheDocument();
    expect(tileAcademy.querySelector('[data-cap-mark]')).toHaveStyle({ left: '90%' });
  });

  it('turns «Academia» gold from 80 % of the videos’ ceiling, and says when it is full', async () => {
    const academy = academyDefault.body.academy;
    const video = (usedBytes: number, readyVideos: number) =>
      HttpResponse.json({ academy: { ...academy, video: { ...academy.video, usedBytes, readyVideos } } });
    server.use(http.get('/admin/data/health/academy', () => video(5_200_000_000, 1)));
    const { user } = await openHealth();

    let tileAcademy = tile('Academia');
    expect(tileAcademy).toHaveClass('bg-tile-gold');
    expect(within(tileAcademy).getByText('Perto do teto dos vídeos.')).toBeInTheDocument();
    expect(within(tileAcademy).getByText('1 vídeo')).toBeInTheDocument();
    expect(within(tileAcademy).queryByText('Perto do teto do mês.')).not.toBeInTheDocument();

    server.use(http.get('/admin/data/health/academy', () => video(academy.video.ceilingBytes, 20)));
    await user.click(screen.getByRole('button', { name: 'Atualizar' }));
    tileAcademy = tile('Academia');
    expect(
      await within(tileAcademy).findByText('Espaço dos vídeos cheio: um vídeo novo só entra quando houver espaço.'),
    ).toBeInTheDocument();
    expect(within(tileAcademy).getByText('6 GB de 6 GB (100,0 %)')).toBeInTheDocument();
  });

  it('turns «Canais e aulas ao vivo» gold, with the cost, when both apps together pass the free tier', async () => {
    server.use(
      http.get('/admin/data/health/voice', () =>
        HttpResponse.json({
          voice: {
            ...voiceDefault.body.voice,
            egressBytes: { used: 600_000_000_000, limit: 1_000_000_000_000 },
            forecastBytes: 700_000_000_000,
            academy: { egressBytes: 400_000_000_000, forecastBytes: 544_000_000_000 },
            total: { egressBytes: { used: 1_000_000_000_000, limit: 1_000_000_000_000 }, forecastBytes: 1_244_000_000_000 },
            costUsd: { month: 0.01, forecast: 12.2 },
            rooms: { open: 1, people: 1, micsOn: 1 },
          },
        }),
      ),
    );
    await openHealth();

    const voice = tile('Canais e aulas ao vivo');
    expect(voice).toHaveClass('bg-tile-gold');
    expect(within(voice).getByRole('progressbar', { name: 'Faixa grátis do mês' })).toHaveAttribute('aria-valuenow', '100');
    expect(within(voice).getByText('Agora nos Canais: 1 sala, 1 pessoa, 1 microfone ligado.')).toBeInTheDocument();
    expect(within(voice).getByText('Previsão do mês: uns 1.244 GB, cerca de US$ 12,20 acima da faixa grátis.')).toBeInTheDocument();
    expect(within(voice).getByText('Custo no mês: US$ 0,01 até agora; previsão de US$ 12,20.')).toBeInTheDocument();
  });

  it('reads another environment and period from the buttons, and keeps them in the address', async () => {
    const summaries = recordRequests('/admin/data/health/summary');
    const { user, router } = await openHealth();

    await user.click(screen.getByRole('button', { name: 'Beta' }));
    await user.click(screen.getByRole('button', { name: '7 dias' }));

    await waitFor(() => {
      expect(summaries.map((request) => new URL(request.url).search)).toContain('?env=beta&range=7d');
    });
    expect(router.state.location.search).toBe('?ambiente=beta&periodo=7d');
    expect(await within(tile('Sinais vitais')).findByText(/requisições nos últimos 7 dias/)).toBeInTheDocument();
  });

  it('reads the address’s period on opening, and every answer again with «Atualizar»', async () => {
    const usage = recordRequests('/admin/data/health/usage');
    const availability = recordRequests('/admin/data/health/availability');
    const { user } = await openHealth('/dados/saude?ambiente=beta&periodo=30d');

    expect(screen.getByRole('button', { name: '30 dias' })).toHaveAttribute('aria-pressed', 'true');
    expect(new URL(availability[0]?.url ?? '').search).toBe('?range=30d');
    expect(usage).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Atualizar' }));
    await waitFor(() => {
      expect(usage).toHaveLength(2);
    });
  });

  it('turns the usage tile gold from 80 % of an allowance', async () => {
    const usage = usageDefault.body.usage;
    server.use(
      http.get('/admin/data/health/usage', () =>
        HttpResponse.json({ usage: { ...usage, workerRequests: { used: 80_000, limit: 100_000 } } }),
      ),
    );
    await openHealth();

    expect(tile('Plano gratuito hoje')).toHaveClass('bg-tile-gold');
  });

  it('turns the usage tile gold from 80 % of the Durable Object requests', async () => {
    const usage = usageDefault.body.usage;
    server.use(
      http.get('/admin/data/health/usage', () =>
        HttpResponse.json({ usage: { ...usage, durableObjectRequests: { used: 80_000, limit: 100_000 } } }),
      ),
    );
    await openHealth();

    expect(tile('Plano gratuito hoje')).toHaveClass('bg-tile-gold');
  });

  it('reads the images of the chosen environment and period, dark while all is well', async () => {
    useData('empty');
    const storage = recordRequests('/admin/data/health/storage');
    renderRoute('/dados/saude?ambiente=beta&periodo=1h', { session: 'admin' });

    const images = await screen.findByRole('region', { name: 'Imagens' });
    await within(images).findByText('Armazenado');
    expect(new URL(storage[0]?.url ?? '').search).toBe('?env=beta&range=1h');
    expect(images).toHaveClass('bg-forest-green');
    expect(within(images).getByText('Bucket de beta').nextElementSibling).toHaveTextContent('0 B em 0 arquivos');
    expect(within(images).getByText('Envios na última hora').nextElementSibling).toHaveTextContent('0 aceitos · nenhum recusado');
  });

  it('says the Academia is not configured yet while its Realtime app is missing', async () => {
    useData('empty');
    renderRoute('/dados/saude', { session: 'admin' });

    const voice = await screen.findByRole('region', { name: 'Canais e aulas ao vivo' });
    await within(voice).findByText('Faixa grátis do mês');
    expect(voice).toHaveClass('bg-forest-green');
    const [channels, academy] = within(within(voice).getByRole('list', { name: 'Uso por app' })).getAllByRole('listitem');
    expect(channels).toHaveTextContent('Canais0 GB · previsão 0 GB');
    expect(academy).toHaveTextContent('Academiaainda não configurada');
    expect(within(voice).getByText('0 GB de 1.000 GB grátis no mês, somando os dois')).toBeInTheDocument();
  });

  it('reads the Academia of the chosen environment, with no measure before its first class', async () => {
    useData('empty');
    const academy = recordRequests('/admin/data/health/academy');
    renderRoute('/dados/saude?ambiente=beta', { session: 'admin' });

    const tileAcademy = await screen.findByRole('region', { name: 'Academia' });
    await within(tileAcademy).findByText('Pessoas-hora do mês');
    expect(new URL(academy[0]?.url ?? '').search).toBe('?env=beta');
    expect(tileAcademy).toHaveClass('bg-forest-green');
    expect(within(tileAcademy).getByRole('img', { name: 'Pessoas-hora do mês: Beta: 0 usadas e 0 agendadas, de 720 pessoas-hora' })).toBeInTheDocument();
    expect(within(tileAcademy).getByText('GB por pessoa-hora:').parentElement).toHaveTextContent(
      'GB por pessoa-hora: sem medição ainda, estimativa 1,1',
    );
    expect(within(tileAcademy).getByText('Realtime da Academia ainda não configurado.')).toBeInTheDocument();
    expect(within(tileAcademy).getByText('0 B de 300 MB (0,0 %)')).toBeInTheDocument();
    expect(within(tileAcademy).getByText('0 h de aula guardadas')).toBeInTheDocument();
    expect(within(tileAcademy).getByText('0 vídeos')).toBeInTheDocument();
  });

  it('turns the images tile gold and says the removal stopped when files wait past their time', async () => {
    const base = storageDefault.body.storage;
    server.use(
      http.get('/admin/data/health/storage', () =>
        HttpResponse.json({
          storage: { ...base, bucket: { ...base.bucket, operationErrors: 0 }, cleanup: { awaitingRemoval: 4, expiredPending: 1 } },
        }),
      ),
    );
    await openHealth();

    const images = tile('Imagens');
    expect(images).toHaveClass('bg-tile-gold');
    expect(within(images).getByText('Parada: 4 apagadas e 1 expiradas ainda guardadas.')).toBeInTheDocument();
    expect(within(images).getByText('Bucket de produção').nextElementSibling).toHaveTextContent(/^1 GB em 2\.311 arquivos$/);
  });

  it('shows a bucket’s value while the pointer is over its column', async () => {
    await openHealth();
    const traffic = tile('Tráfego');
    const columns = traffic.querySelector('figure')?.querySelectorAll('[data-bar]') ?? [];
    const last = columns[columns.length - 2];

    if (last === undefined) {
      throw new Error('no bars');
    }
    fireEvent.mouseEnter(last);
    expect(within(traffic).getByText('11:00 · 210 requisições')).toBeInTheDocument();
    fireEvent.mouseLeave(last.parentElement ?? last);
    expect(within(traffic).queryByText('11:00 · 210 requisições')).not.toBeInTheDocument();
  });

  it('says so when the period had nothing', async () => {
    useData('empty');
    renderRoute('/dados/saude', { session: 'admin' });

    expect(await within(await screen.findByRole('region', { name: 'Rotas' })).findByText('Nenhuma requisição no período.')).toBeInTheDocument();
    expect(await within(tile('Disponibilidade')).findByText('Nenhuma verificação no período.')).toBeInTheDocument();
    expect(await within(tile('Erros')).findByText('Nenhum erro 5xx no período.')).toBeInTheDocument();
    expect(await within(tile('Erros')).findByText('Nenhum erro no navegador no período.')).toBeInTheDocument();
    expect(tile('Erros')).toHaveClass('bg-forest-green');
    expect(within(tile('Sinais vitais')).getAllByText('—')).toHaveLength(2);
  });

  it('offers «Tentar novamente» when Cloudflare fails, and reads again', async () => {
    useData('error');
    const user = userEvent.setup();
    renderRoute('/dados/saude', { session: 'admin' });
    const routes = await screen.findByRole('region', { name: 'Rotas' });

    expect(await within(routes).findByRole('alert')).toHaveTextContent('Os dados não responderam agora.');
    useData('default');
    await user.click(within(routes).getByRole('button', { name: 'Tentar novamente' }));
    expect(await within(routes).findByRole('table')).toBeInTheDocument();
  });

  it('offers nothing to try again when the account is refused', async () => {
    useData('forbidden');
    renderRoute('/dados/saude', { session: 'admin' });
    const usage = await screen.findByRole('region', { name: 'Plano gratuito hoje' });

    expect(await within(usage).findByRole('alert')).toHaveTextContent('Sua conta não tem acesso aos dados.');
    expect(within(usage).queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
  });

  it('is the not-found page for anyone but an admin, with no request', async () => {
    const requests = recordRequests('/admin/data/*');
    renderRoute('/dados/saude');

    expect(await screen.findByRole('heading', { level: 1, name: 'Página não encontrada' })).toBeInTheDocument();
    expect(requests).toEqual([]);
  });
});

describe('/dados', () => {
  it('leads to «Saúde», and from there to «Insights»', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/dados', { session: 'admin' });
    await expectFocusedPageTitle('Dados: saúde');
    expect(router.state.location.pathname).toBe('/dados/saude');

    await user.click(screen.getByRole('link', { name: 'Insights' }));
    await expectFocusedPageTitle('Dados: insights');
    expect(document.title).toBe('Insights · Dados · OGLAB');
    expect(screen.getByRole('link', { name: 'Insights' })).toHaveAttribute('aria-current', 'page');
  });

  it('is the not-found page under any other path', async () => {
    renderRoute('/dados/outra', { session: 'admin' });

    expect(await screen.findByRole('heading', { level: 1, name: 'Página não encontrada' })).toBeInTheDocument();
  });
});
