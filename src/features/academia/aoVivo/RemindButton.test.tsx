import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import unavailable from '../../../../contracts/academy-live/v1/unavailable.json';
import { ToastProvider } from '../../../components/Toast';
import { fixtureResponse } from '../../../mocks/sessionHandlers';
import { gate } from '../../../test/authMocks';
import { renderRoute } from '../../../test/renderRoute';
import { server } from '../../../test/server';
import { useLiveSummary } from '../api/academyQueries';
import { NotifyNextButton } from './NotifyNextButton';
import { RemindButton } from './RemindButton';

function Agenda() {
  const { data } = useLiveSummary();

  if (data === undefined) {
    return <p>Carregando</p>;
  }
  return (
    <>
      <ul>
        {data.upcoming.map((item) => (
          <li key={item.id}>
            <span id={`title-${item.id}`}>{item.title}</span>
            <RemindButton classId={item.id} reminded={item.reminded} describedBy={`title-${item.id}`} />
          </li>
        ))}
      </ul>
      <NotifyNextButton notifyNext={data.notifyNext} />
      <p>{data.notifyNext ? 'avisar: sim' : 'avisar: não'}</p>
    </>
  );
}

/** A button fed by a fixed state, as a screen whose read is not the shared summary. */
function Lonely() {
  return <RemindButton classId="lc-3f9a1c2b7d4e" reminded={false} className="w-full" />;
}

const routeTable = (element: React.ReactNode) => [{ path: '/', element: <ToastProvider>{element}</ToastProvider> }];

describe('RemindButton and NotifyNextButton', () => {
  it('turns a reminder on at once, keeps it, and turns it off again', async () => {
    const user = userEvent.setup();
    renderRoute('/', { routeTable: routeTable(<Agenda />) });

    const remind = await screen.findByRole('button', { description: 'Roda de conversa: primeiro cultivo' });

    expect(remind).toHaveAccessibleName('Lembrar');
    await user.click(remind);
    expect(remind).toHaveAccessibleName('Lembrete ativo');
    expect(await screen.findByText('Lembrete ativo: avisamos aqui no app quando a sala abrir.')).toBeInTheDocument();
    await user.click(remind);
    expect(await screen.findByText('Lembrete desligado.')).toBeInTheDocument();
    expect(remind).toHaveAccessibleName('Lembrar');
  });

  it('ignores a second press while the first is on its way', async () => {
    const user = userEvent.setup();
    const held = gate();
    let calls = 0;
    server.use(
      http.put('/academy/live/:classId/reminder', async () => {
        calls += 1;
        await held.opened;
      }),
    );
    renderRoute('/', { routeTable: routeTable(<Lonely />) });

    const remind = await screen.findByRole('button', { name: 'Lembrar' });

    await user.click(remind);
    await user.click(remind);
    expect(remind).toHaveAccessibleName('Lembrete ativo');
    held.open();
    await waitFor(() => {
      expect(calls).toBe(1);
    });
  });

  it('keeps the chosen state where the summary is not in the cache', async () => {
    const user = userEvent.setup();
    renderRoute('/', { routeTable: routeTable(<Lonely />) });

    const remind = await screen.findByRole('button', { name: 'Lembrar' });

    await user.click(remind);
    expect(await screen.findByText('Lembrete ativo: avisamos aqui no app quando a sala abrir.')).toBeInTheDocument();
    expect(remind).toHaveAccessibleName('Lembrete ativo');
  });

  it('goes back when og-lab-be refuses', async () => {
    const user = userEvent.setup();
    server.use(http.delete('/academy/live/:classId/reminder', () => fixtureResponse(unavailable)));
    renderRoute('/', { routeTable: routeTable(<Agenda />) });

    const remind = await screen.findByRole('button', { description: 'Secagem e cura sem mofo' });

    expect(remind).toHaveAccessibleName('Lembrete ativo');
    await user.click(remind);
    await waitFor(() => {
      expect(remind).toHaveAccessibleName('Lembrete ativo');
    });
  });

  it('turns «Me avise da próxima» on and off', async () => {
    const user = userEvent.setup();
    renderRoute('/', { routeTable: routeTable(<Agenda />) });

    const notify = await screen.findByRole('button', { name: 'Me avise da próxima' });

    await user.click(notify);
    expect(notify).toHaveAccessibleName('Aviso da próxima ativo');
    expect(await screen.findByText('avisar: sim')).toBeInTheDocument();
    expect(await screen.findByText('Combinado: avisamos aqui no app quando marcarem a próxima aula.')).toBeInTheDocument();
    await user.click(notify);
    expect(await screen.findByText('avisar: não')).toBeInTheDocument();
    expect(await screen.findByText('Aviso da próxima aula desligado.')).toBeInTheDocument();
  });
});
