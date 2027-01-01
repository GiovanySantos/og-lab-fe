import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import classCreated from '../../../../contracts/academy-live/v1/class.created.json';
import forbidden from '../../../../contracts/academy-live/v1/forbidden.json';
import hostNotFound from '../../../../contracts/academy-live/v1/host-not-found.json';
import manageEmpty from '../../../../contracts/academy-live/v1/manage.empty.json';
import previewOver from '../../../../contracts/academy-live/v1/preview.over.json';
import startsInPast from '../../../../contracts/academy-live/v1/starts-in-past.json';
import unavailable from '../../../../contracts/academy-live/v1/unavailable.json';
import { ToastProvider } from '../../../components/Toast';
import { resetMockProfiles } from '../../../mocks/profileHandlers';
import { fixtureResponse } from '../../../mocks/sessionHandlers';
import { recordRequests } from '../../../test/authMocks';
import { renderRoute } from '../../../test/renderRoute';
import { server } from '../../../test/server';
import type { LiveClassWithMonth } from './api/liveContract';
import { saoPauloDate } from './liveFormat';
import { ScheduleDialog } from './ScheduleDialog';

function Opener({ onScheduled }: { readonly onScheduled?: ((result: LiveClassWithMonth) => void) | undefined }) {
  const [open, setOpen] = useState(false);

  return (
    <ToastProvider>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
        }}
      >
        Abrir
      </button>
      {open && (
        <ScheduleDialog
          onScheduled={onScheduled}
          onClose={() => {
            setOpen(false);
          }}
        />
      )}
    </ToastProvider>
  );
}

const nextYear = String(new Date().getFullYear() + 1);

async function openDialog(session: 'admin' | 'signedIn' = 'admin', onScheduled?: (result: LiveClassWithMonth) => void) {
  const user = userEvent.setup();
  renderRoute('/', { session, routeTable: [{ path: '/', element: <Opener onScheduled={onScheduled} /> }] });
  await user.click(await screen.findByRole('button', { name: 'Abrir' }));
  return { user, dialog: await screen.findByRole('dialog', { name: 'Agendar aula ao vivo' }) };
}

describe('ScheduleDialog', () => {
  it('schedules a class that fits, with the month asked as it is typed', async () => {
    const onScheduled = vi.fn();
    const created = recordRequests('/academy/live');
    const { user, dialog } = await openDialog('admin', onScheduled);
    const host = await within(dialog).findByRole('option', { name: '@prof_ana' });

    expect(within(dialog).getByLabelText('Título')).toHaveFocus();
    expect(within(dialog).getByLabelText('Dia')).toHaveValue(saoPauloDate(new Date(), 1));
    expect(within(dialog).getByText('Preencha o título, o dia e o início para ver como fica o mês.')).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('Título'), 'Roda de conversa');
    await user.selectOptions(within(dialog).getByLabelText('Curso (opcional)'), 'Técnicas de Cultivo');
    await user.selectOptions(within(dialog).getByLabelText('Quem ensina'), host);
    await user.clear(within(dialog).getByLabelText('Dia'));
    await user.type(within(dialog).getByLabelText('Dia'), `${nextYear}-03-10`);
    await user.clear(within(dialog).getByLabelText('Início'));
    await user.type(within(dialog).getByLabelText('Início'), '19:00');
    await user.selectOptions(within(dialog).getByLabelText('Duração'), '1h30');
    expect(within(dialog).getByText('Esta aula: até 30 × 1h30 = 45 pessoas-hora')).toBeInTheDocument();
    expect(await within(dialog).findByText('Março fica com 45 de 720 pessoas-hora. Cabe no plano grátis.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Agendar' }));

    expect(await screen.findByText('Aula agendada. Ela já aparece na agenda da Academia.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onScheduled.mock.calls[0]?.[0]).toMatchObject({ class: { title: 'Roda de conversa', release: 'free' } });

    const post = created.find((request) => request.method === 'POST');

    expect(await post?.json()).toEqual({
      title: 'Roda de conversa',
      courseId: '6f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f',
      hostNickname: 'prof_ana',
      startsAt: `${nextYear}-03-10T19:00:00-03:00`,
      durationMinutes: 90,
      capacity: 30,
    });
  });

  it('says how far over the month a class would go, and saves it waiting for a release', async () => {
    server.use(
      http.post('/academy/live/preview', () => fixtureResponse(previewOver)),
      http.post('/academy/live', () =>
        HttpResponse.json({ ...classCreated.body, class: { ...classCreated.body.class, release: 'pending' } }, { status: 201 }),
      ),
    );
    const { user, dialog } = await openDialog();

    await user.type(within(dialog).getByLabelText('Título'), 'Roda');
    expect(
      await within(dialog).findByText(
        'Com janeiro em 680 de 720, esta aula levaria o mês a 760: 40 acima do plano grátis, cerca de R$ 13. Baixe as pessoas ou a duração, ou peça a liberação a um superadmin.',
      ),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Agendar' }));
    expect(await screen.findByText('Aula agendada. Ela aparece para os membros quando um superadmin liberar.')).toBeInTheDocument();
  });

  it('checks the fields before sending', async () => {
    const created = recordRequests('/academy/live');
    const { user, dialog } = await openDialog();

    await within(dialog).findByRole('option', { name: '@prof_ana' });
    await user.clear(within(dialog).getByLabelText('Pessoas no máximo'));
    await user.type(within(dialog).getByLabelText('Pessoas no máximo'), '60');
    expect(within(dialog).getByText('Esta aula: até ? × 1h')).toBeInTheDocument();
    await user.clear(within(dialog).getByLabelText('Dia'));
    await user.click(within(dialog).getByRole('button', { name: 'Agendar' }));

    expect(within(dialog).getByLabelText('Título')).toHaveFocus();
    expect(within(dialog).getByLabelText('Título')).toHaveAccessibleDescription('Escreva o título da aula.');
    expect(within(dialog).getByLabelText('Dia')).toHaveAccessibleDescription('Escolha o dia da aula.');
    expect(within(dialog).getByLabelText('Pessoas no máximo')).toHaveAccessibleDescription(
      'De 2 a 50 pessoas na sala ao mesmo tempo. Escreva um número de 2 a 50.',
    );

    await user.type(within(dialog).getByLabelText('Título'), 'a'.repeat(81));
    await user.type(within(dialog).getByLabelText('Dia'), '2020-01-01');
    await user.click(within(dialog).getByRole('button', { name: 'Agendar' }));
    expect(within(dialog).getByLabelText('Título')).toHaveAccessibleDescription('O título tem até 80 caracteres.');
    expect(within(dialog).getByLabelText('Início')).toHaveAccessibleDescription(
      'Horário de Brasília. Escolha um dia e um início que ainda não passaram.',
    );
    expect(created.filter((request) => request.method === 'POST' && !request.url.endsWith('/preview'))).toHaveLength(0);
  });

  it('sends a start og-lab-be finds in the past back to the day', async () => {
    server.use(http.post('/academy/live', () => fixtureResponse(startsInPast)));
    const { user, dialog } = await openDialog();

    await within(dialog).findByRole('option', { name: '@prof_ana' });
    await user.type(within(dialog).getByLabelText('Título'), 'Roda');
    await user.click(within(dialog).getByRole('button', { name: 'Agendar' }));
    await waitFor(() => {
      expect(within(dialog).getByLabelText('Dia')).toHaveFocus();
    });
    expect(within(dialog).getByLabelText('Dia')).toHaveAccessibleDescription('Esse horário já passou. Escolha um dia e um início no futuro.');
  });

  it('shows another refusal in the dialog', async () => {
    server.use(http.post('/academy/live', () => fixtureResponse(hostNotFound)));
    const { user, dialog } = await openDialog();

    await within(dialog).findByRole('option', { name: '@prof_ana' });
    await user.type(within(dialog).getByLabelText('Título'), 'Roda');
    await user.click(within(dialog).getByRole('button', { name: 'Agendar' }));
    expect(await within(dialog).findByText('Essa pessoa não pode dar aulas. Escolha outra em «Quem ensina».', { selector: 'p' })).toBeInTheDocument();
  });

  it('tells when the month cannot be worked out', async () => {
    server.use(http.post('/academy/live/preview', () => fixtureResponse(unavailable)));
    const { user, dialog } = await openDialog();

    await user.type(within(dialog).getByLabelText('Título'), 'Roda');
    expect(await within(dialog).findByText('Não foi possível calcular o mês agora.')).toBeInTheDocument();
  });

  it('tells when og-lab-be finds the start in the past while previewing', async () => {
    server.use(http.post('/academy/live/preview', () => fixtureResponse(startsInPast)));
    const { user, dialog } = await openDialog();

    await user.type(within(dialog).getByLabelText('Título'), 'Roda');
    expect(await within(dialog).findByText('Escolha um dia e um início que ainda não passaram.', { selector: '[role="status"]' })).toBeInTheDocument();
  });

  it('schedules a teacher’s class as their own', async () => {
    server.use(http.get('/academy/manage/live', () => fixtureResponse(manageEmpty)), http.post('/academy/live', () => fixtureResponse(forbidden)));
    const { user, dialog } = await openDialog('signedIn');

    expect(await within(dialog).findByText('@aninha (você)')).toBeInTheDocument();
    expect(within(dialog).queryByLabelText('Quem ensina')).not.toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('Título'), 'Roda');
    await user.click(within(dialog).getByRole('button', { name: 'Agendar' }));
    expect(await within(dialog).findByText('Sua conta não pode fazer isso nas aulas ao vivo.', { selector: 'p' })).toBeInTheDocument();
  });

  it('asks for a nickname before a teacher schedules', async () => {
    resetMockProfiles('new');
    server.use(http.get('/academy/manage/live', () => fixtureResponse(manageEmpty)));
    const { dialog } = await openDialog('signedIn');

    expect(await within(dialog).findByText('Escolha seu @apelido no Início antes de agendar uma aula.', { selector: 'p' })).toBeInTheDocument();
  });

  it('says when the courses and the hosts cannot be read, and closes on «Cancelar»', async () => {
    server.use(http.get('/academy/manage/live', () => fixtureResponse(unavailable)));
    const { user, dialog } = await openDialog();

    expect(
      await within(dialog).findByText('Não foi possível carregar os cursos e quem ensina. Feche e tente de novo.', { selector: 'p' }),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
