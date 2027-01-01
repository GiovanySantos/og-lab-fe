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

async function openUsage() {
  renderAcademiaRoute('/gestao/academia', { session: 'admin' });
  const usage = await screen.findByRole('region', { name: 'Aulas ao vivo no mês' });
  await within(usage).findByText('Pessoas-hora do mês');
  return usage;
}

describe('«Gestão › Academia», «Aulas ao vivo no mês»', () => {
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
    const usage = await screen.findByRole('region', { name: 'Aulas ao vivo no mês' });

    expect(await within(usage).findByRole('alert')).toHaveTextContent('Não foi possível carregar estes dados.');
    expect(within(usage).queryByText(/teto/)).not.toBeInTheDocument();
  });
});
