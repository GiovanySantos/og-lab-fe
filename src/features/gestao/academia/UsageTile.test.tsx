import { screen, within } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';

import academyDefault from '../../../../contracts/data/v1/academy.default.json';
import { recordRequests } from '../../../test/authMocks';
import { renderAcademiaRoute } from '../../../test/renderRoute';
import { server } from '../../../test/server';

const academy = academyDefault.body.academy;

function answerHours(used: number, scheduled: number) {
  server.use(
    http.get('/admin/data/health/academy', () =>
      HttpResponse.json({ academy: { ...academy, personHours: { used, scheduled, free: Math.max(0, 720 - used - scheduled), cap: 720 } } }),
    ),
  );
}

function answerVideo(usedBytes: number) {
  server.use(
    http.get('/admin/data/health/academy', () =>
      HttpResponse.json({ academy: { ...academy, video: { ...academy.video, usedBytes } } }),
    ),
  );
}

async function openUsage() {
  renderAcademiaRoute('/gestao/academia', { session: 'admin' });
  const usage = await screen.findByRole('region', { name: 'Uso da Academia' });
  await within(usage).findByText('Pessoas-hora do mês');
  return usage;
}

describe('«Gestão › Academia», «Uso da Academia»', () => {
  it('shows the month’s person-hours of the app’s own environment against the cap', async () => {
    const requests = recordRequests('/admin/data/health/academy');
    const usage = await openUsage();

    expect(new URL(requests[0]?.url ?? '').search).toBe('?env=prod');
    expect(usage).toHaveClass('bg-tile-gold');
    expect(within(usage).getByText('Produção · dezembro de 2026')).toBeInTheDocument();
    expect(
      within(usage).getByRole('img', { name: 'Pessoas-hora do mês: 410,5 usadas e 120 agendadas, de 720 pessoas-hora' }),
    ).toBeInTheDocument();
    expect(within(usage).getByText('530,5 de 720 (73,68 %)')).toBeInTheDocument();
    expect(within(usage).queryByText(/teto/)).not.toBeInTheDocument();
    expect(within(usage).getByRole('img', { name: 'Espaço dos vídeos: 2,5 GB usados de 6 GB' })).toBeInTheDocument();
    expect(within(usage).getByText('4,6 h de aula guardadas')).toBeInTheDocument();
    expect(within(usage).getByText('19 vídeos')).toBeInTheDocument();
  });

  it('says the videos are near their ceiling from 80 %', async () => {
    answerVideo(5_200_000_000);
    const usage = await openUsage();

    expect(within(usage).getByText('Vídeos perto do teto')).toBeInTheDocument();
    expect(within(usage).getByText('Perto do teto dos vídeos.')).toBeInTheDocument();
  });

  it('says the videos reached their ceiling', async () => {
    answerVideo(academy.video.ceilingBytes);
    const usage = await openUsage();

    expect(within(usage).getByText('Vídeos no teto')).toBeInTheDocument();
    expect(within(usage).getByText('Espaço dos vídeos cheio: um vídeo novo só entra quando houver espaço.')).toBeInTheDocument();
  });

  it('says it is near the cap from 80 %, used and scheduled together', async () => {
    answerHours(500, 80);
    const usage = await openUsage();

    expect(within(usage).getByText('Perto do teto')).toBeInTheDocument();
    expect(within(usage).getByText('Perto do teto do mês.')).toBeInTheDocument();
  });

  it('says it passed the cap, and that a new class needs a superadmin', async () => {
    answerHours(700, 100);
    const usage = await openUsage();

    expect(within(usage).getByText('Acima do teto')).toBeInTheDocument();
    expect(within(usage).getByText('800 de 720 pessoas-hora: 80 acima do teto do mês.')).toBeInTheDocument();
    expect(within(usage).getByText('Passou do teto: uma aula nova só entra com a liberação de um superadmin.')).toBeInTheDocument();
  });

  it('says so when the numbers do not come', async () => {
    server.use(http.get('/admin/data/health/academy', () => HttpResponse.json({ academy: null })));
    renderAcademiaRoute('/gestao/academia', { session: 'admin' });
    const usage = await screen.findByRole('region', { name: 'Uso da Academia' });

    expect(await within(usage).findByRole('alert')).toHaveTextContent('Não foi possível carregar estes dados.');
    expect(within(usage).queryByText(/teto/)).not.toBeInTheDocument();
  });
});
