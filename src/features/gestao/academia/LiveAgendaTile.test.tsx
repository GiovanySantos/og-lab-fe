import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';

import forbidden from '../../../../contracts/academy-live/v1/forbidden.json';
import manageDefault from '../../../../contracts/academy-live/v1/manage.default.json';
import notPending from '../../../../contracts/academy-live/v1/not-pending.json';
import unavailable from '../../../../contracts/academy-live/v1/unavailable.json';
import { ToastProvider } from '../../../components/Toast';
import { saoPauloMonth } from '../../academia/aoVivo/liveFormat';
import { seedSuperadminDemo } from '../../../mocks/mockDirectory';
import { fixtureResponse } from '../../../mocks/sessionHandlers';
import { recordRequests } from '../../../test/authMocks';
import { renderRoute } from '../../../test/renderRoute';
import { server } from '../../../test/server';
import { LiveAgendaTile } from './LiveAgendaTile';

const routeTable = [
  {
    path: '/',
    element: (
      <ToastProvider>
        <LiveAgendaTile />
      </ToastProvider>
    ),
  },
];

/** The fixture's classes, the second open now and the third paused, as the mock serves them. */
function answerWithFixture(overrides: Partial<typeof manageDefault.body> = {}) {
  const [ended, open, paused, pending] = manageDefault.body.classes;
  const body = { ...manageDefault.body, classes: [pending, paused && { ...paused, status: 'paused' }, ended, open && { ...open, status: 'open', canCancel: false }], ...overrides };

  server.use(http.get('/academy/manage/live', () => HttpResponse.json(body, { headers: { 'Cache-Control': 'no-store' } })));
}

async function renderTile() {
  const user = userEvent.setup();
  const rendered = renderRoute('/', { session: 'admin', routeTable });
  const tile = await screen.findByRole('region', { name: 'Agenda ao vivo' });
  return { user, tile, ...rendered };
}

describe('LiveAgendaTile', () => {
  it('lists the month’s classes by start, with their hours and their state', async () => {
    answerWithFixture();
    const { tile } = await renderTile();
    const list = await within(tile).findByRole('list', { name: 'Aulas ao vivo de janeiro' });
    const rows = within(list).getAllByRole('listitem');

    expect(within(tile).getByText('janeiro de 2027')).toBeInTheDocument();
    expect(rows.map((row) => within(row).getByText(/^(Pragas|Plantão|Secagem|Roda)/u).textContent)).toEqual([
      'Pragas sem veneno',
      'Plantão de dúvidas: Floração',
      'Secagem e cura sem mofo',
      'Roda de conversa: primeiro cultivo',
    ]);
    const [ended, open, paused, pending] = rows;

    expect(ended).toHaveTextContent('@prof_ana · até 30 pessoas · 1h30 · encerrada');
    expect(ended).toHaveTextContent('41,5 pessoas-hora');
    expect(ended).toHaveTextContent('terça-feira, 5 de janeiro às 19:00');
    expect(open).toHaveTextContent('sala aberta');
    expect(paused).toHaveTextContent('pausada: o mês chegou ao limite');
    expect(pending).toHaveTextContent('Precisa de liberação');
    expect(within(pending ?? tile).getByRole('button', { name: 'Liberar: Roda de conversa: primeiro cultivo' })).toBeInTheDocument();
    expect(within(ended ?? tile).queryByRole('button')).not.toBeInTheDocument();
    expect(within(tile).getByText('Limite: 720 pessoas-hora por mês.')).toBeInTheDocument();
  });

  it('cancels a class after a confirmation', async () => {
    answerWithFixture();
    const requests = recordRequests('/academy/manage/live');
    const { user, tile } = await renderTile();

    await user.click(await within(tile).findByRole('button', { name: 'Cancelar: Secagem e cura sem mofo' }));
    const dialog = screen.getByRole('dialog', { name: 'Cancelar a aula «Secagem e cura sem mofo»?' });
    const before = requests.length;

    expect(within(dialog).getByRole('button', { name: 'Voltar' })).toHaveFocus();
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar aula' }));
    expect(await screen.findByText('Aula «Secagem e cura sem mofo» cancelada.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => {
      expect(requests.length).toBeGreaterThan(before);
    });
  });

  it('lets the superadmin release a class waiting for it', async () => {
    seedSuperadminDemo();
    answerWithFixture();
    const { user, tile } = await renderTile();

    await user.click(await within(tile).findByRole('button', { name: 'Liberar: Roda de conversa: primeiro cultivo' }));
    const dialog = screen.getByRole('dialog', { name: 'Liberar a aula «Roda de conversa: primeiro cultivo»?' });

    expect(dialog).toHaveTextContent('Ela passa do limite de janeiro');
    await user.click(within(dialog).getByRole('button', { name: 'Liberar' }));
    expect(await screen.findByText('Aula «Roda de conversa: primeiro cultivo» liberada. Ela já aparece na agenda da Academia.')).toBeInTheDocument();
  });

  it('keeps a refused release in its dialog and reads the agenda again', async () => {
    answerWithFixture();
    server.use(http.post('/academy/live/:classId/release', () => fixtureResponse(notPending)));
    const requests = recordRequests('/academy/manage/live');
    const { user, tile } = await renderTile();

    await user.click(await within(tile).findByRole('button', { name: 'Liberar: Roda de conversa: primeiro cultivo' }));
    const dialog = screen.getByRole('dialog');
    const before = requests.length;

    await user.click(within(dialog).getByRole('button', { name: 'Liberar' }));
    expect(await within(dialog).findByText('Essa aula já não precisa de liberação. A lista foi atualizada.', { selector: 'p' })).toBeInTheDocument();
    await waitFor(() => {
      expect(requests.length).toBeGreaterThan(before);
    });
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps a refused cancellation in its dialog', async () => {
    answerWithFixture();
    server.use(http.delete('/academy/live/:classId', () => fixtureResponse(unavailable)));
    const { user, tile } = await renderTile();

    await user.click(await within(tile).findByRole('button', { name: 'Cancelar: Secagem e cura sem mofo' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar aula' }));
    expect(await within(screen.getByRole('dialog')).findByText('Não foi possível falar com o servidor agora. Tente de novo em instantes.', { selector: 'p' })).toBeInTheDocument();
  });

  it('opens the months around it and the scheduling dialog', async () => {
    const requests = recordRequests('/academy/manage/live');
    const { user, tile } = await renderTile();
    const current = saoPauloMonth(new Date());

    await within(tile).findByRole('button', { name: 'Próximo mês' });
    expect(new URL(requests[0]?.url ?? '').searchParams.has('month')).toBe(false);
    await user.click(within(tile).getByRole('button', { name: 'Próximo mês' }));
    await user.click(await within(tile).findByRole('button', { name: 'Mês anterior' }));
    await waitFor(() => {
      expect(requests.map((request) => new URL(request.url).searchParams.get('month'))).toContain(current);
    });
    expect(await within(tile).findByText(/^Nenhuma aula ao vivo em|^Carregando/u)).toBeInTheDocument();

    await user.click(within(tile).getByRole('button', { name: 'Agendar aula' }));
    expect(screen.getByRole('dialog', { name: 'Agendar aula ao vivo' })).toBeInTheDocument();
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar' }));
    expect(within(tile).getByRole('button', { name: 'Agendar aula' })).toHaveFocus();
  });

  it('changes the cap for the superadmin', async () => {
    seedSuperadminDemo();
    answerWithFixture();
    const { user, tile } = await renderTile();

    await user.click(await within(tile).findByRole('button', { name: 'Mudar limite' }));
    const dialog = screen.getByRole('dialog', { name: 'Limite das aulas ao vivo' });
    const field = within(dialog).getByLabelText('Pessoas-hora por mês');

    expect(field).toHaveValue(720);
    expect(field).toHaveAccessibleDescription(/O plano grátis cobre 720 pessoas-hora por mês/u);
    await user.clear(field);
    await user.click(within(dialog).getByRole('button', { name: 'Salvar limite' }));
    expect(field).toHaveAccessibleDescription(/Escreva um número inteiro de 0 a 100\.000\./u);
    await user.type(field, '1080');
    expect(field).toHaveAccessibleDescription(/^360 acima do plano grátis \(720\): um mês cheio custaria cerca de R\$ 113\./u);
    await user.click(within(dialog).getByRole('button', { name: 'Salvar limite' }));
    expect(await screen.findByText('Limite das aulas ao vivo: 1.080 pessoas-hora por mês.')).toBeInTheDocument();
  });

  it('keeps a refused cap in its dialog', async () => {
    answerWithFixture();
    server.use(http.put('/academy/manage/live/cap', () => fixtureResponse(forbidden)));
    const { user, tile } = await renderTile();

    await user.click(await within(tile).findByRole('button', { name: 'Mudar limite' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Salvar limite' }));
    expect(await within(screen.getByRole('dialog')).findByText('Sua conta não pode fazer isso nas aulas ao vivo.', { selector: 'p' })).toBeInTheDocument();
  });

  it('says when the agenda cannot be read, and tries again', async () => {
    server.use(http.get('/academy/manage/live', () => fixtureResponse(unavailable)));
    const { user, tile } = await renderTile();

    expect(await within(tile).findByText('Não foi possível carregar a agenda ao vivo.')).toBeInTheDocument();
    server.resetHandlers();
    answerWithFixture({ classes: [] });
    await user.click(within(tile).getByRole('button', { name: 'Tentar novamente' }));
    expect(await within(tile).findByText('Nenhuma aula ao vivo em janeiro.')).toBeInTheDocument();
  });

  it('says when the account may not see the agenda', async () => {
    server.use(http.get('/academy/manage/live', () => fixtureResponse(forbidden)));
    const { tile } = await renderTile();

    expect(await within(tile).findByText('Sua conta não pode fazer isso nas aulas ao vivo.')).toBeInTheDocument();
  });
});
