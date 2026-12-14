import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import created from '../../../../contracts/academy/v1/live-class-schedule.created.json';
import scheduleError from '../../../../contracts/academy/v1/live-class-schedule.error.json';
import notFound from '../../../../contracts/academy/v1/not-found.json';
import { accessHandlers } from '../../../mocks/accessHandlers';
import { anaId, brunoId, makeMockTeacher } from '../../../mocks/mockDirectory';
import { type ScheduleScenario, scheduleHandlers } from '../../../mocks/scheduleHandlers';
import { brasiliaInstant, cancelClass, schedule, updateClass } from '../../../mocks/scheduleStore';
import { fixtureResponse } from '../../../mocks/sessionHandlers';
import { recordRequests } from '../../../test/authMocks';
import { expectStableLayout, layoutShape } from '../../../test/layoutStability';
import { expectFocusedPageTitle } from '../../../test/pageTitle';
import { renderRoute } from '../../../test/renderRoute';
import { server } from '../../../test/server';
import { classRoomPath, scheduledClassPath } from '../academiaPaths';
import { schedulePaths, scheduleKey } from './scheduleApi';
import type { Schedule } from './scheduleContract';
import { defaultStart, startsAtOf } from './scheduleRules';
// Loaded up front, so the lazy route resolves at once.
import './SchedulePage';

const admin = { id: brunoId, isAdmin: true };
const dayMs = 24 * 60 * 60_000;

/** The mock's classes: Ana's, running; Bruno's, in two days; one with no teacher, in four. */
const liveId = '7c000001-3333-4333-8333-000000000001';
const brunosId = '7c000001-3333-4333-8333-000000000002';
const noTeacherId = '7c000001-3333-4333-8333-000000000003';
const zoomOff = 'O Zoom ainda não foi configurado. Fale com a equipe.';

const list = () => screen.getByRole('list', { name: 'Agenda de aulas' });
const panel = () => within(screen.getByRole('region', { name: 'Aula escolhida' }));
const dialog = (name: string) => within(screen.getByRole('dialog', { name }));

async function open(person: 'admin' | 'teacher' = 'admin', path = '/academia/agenda') {
  const user = userEvent.setup();

  if (person === 'teacher') {
    makeMockTeacher(anaId);
  }
  const rendered = renderRoute(path, { session: person === 'admin' ? 'admin' : 'signedIn' });
  await screen.findByRole('list', { name: 'Agenda de aulas' });
  return { ...rendered, user };
}

function use(scenario: ScheduleScenario) {
  server.use(...scheduleHandlers({ schedule: scenario }));
}

/** Below `md`: one screen at a time. */
function onAPhone() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

function setStart(form: ReturnType<typeof dialog>, date: string, time: string) {
  fireEvent.change(form.getByLabelText('Data'), { target: { value: date } });
  fireEvent.change(form.getByLabelText('Horário (de Brasília)'), { target: { value: time } });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('/academia/agenda', () => {
  it('shows an admin every class with its teacher, and opens the first beside the list', async () => {
    const { router } = await open();

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(scheduledClassPath(liveId));
    });
    await expectFocusedPageTitle('Agenda de aulas');
    expect(document.title).toBe('Agenda de aulas · OGLAB');
    const rows = within(list()).getAllByRole('link');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent(/^Conversa com especialistas.+ · 1 h 30 minAna SouzaAo vivo$/);
    expect(rows[1]).toHaveTextContent(/^História e cultura.+ · 1 hBruno LimaAgendada$/);
    expect(rows[2]).toHaveTextContent(/^Genética e pesquisa.+ · 50 minSem professorAgendada$/);
    await waitFor(() => {
      expect(within(list()).getByRole('link', { name: /Conversa com/ })).toHaveAttribute('aria-current', 'true');
    });
    expect(screen.getByRole('link', { name: 'Academia OG', current: false })).toBeInTheDocument();
  });

  it('shows a teacher only their own classes, without saying whose they are', async () => {
    await open('teacher');

    const rows = within(list()).getAllByRole('link');
    expect(rows).toHaveLength(1);
    expect(rows[0]).not.toHaveTextContent('Ana Souza');
    await waitFor(() => {
      expect(panel().getByText('ana.souza@example.com')).toBeInTheDocument();
    });
    expect(panel().queryByText('Professor')).not.toBeInTheDocument();
  });

  it('is the not-found page for a member, with no request', async () => {
    const requests = recordRequests(schedulePaths.schedule);
    renderRoute('/academia/agenda');

    await expectFocusedPageTitle('Página não encontrada');
    expect(requests).toHaveLength(0);
  });

  it('does not exist where the Academia OG is not released', async () => {
    renderRoute('/academia/agenda', { session: 'admin', academia: false });

    await expectFocusedPageTitle('Página não encontrada');
  });

  it('says when the access could not be read, and tries again', async () => {
    const user = userEvent.setup();
    server.use(...accessHandlers({ access: 'error' }));
    renderRoute('/academia/agenda', { session: 'admin' });

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível verificar seu acesso.');
    server.use(...accessHandlers({ access: 'default' }));
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    expect(await screen.findByRole('list', { name: 'Agenda de aulas' })).toBeInTheDocument();
  });

  it('shows one screen at a time on a phone', async () => {
    onAPhone();
    const { router, user } = await open();

    expect(router.state.location.pathname).toBe('/academia/agenda');
    expect(screen.queryByRole('region', { name: 'Aula escolhida' })).not.toBeInTheDocument();

    await user.click(within(list()).getByRole('link', { name: /História e cultura/ }));
    expect(panel().getByRole('heading', { level: 2, name: 'História e cultura' })).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Agenda de aulas' })).not.toBeInTheDocument();

    await user.click(panel().getByRole('link', { name: 'Agenda de aulas' }));
    expect(list()).toBeInTheDocument();
  });

  it('says so when there is no class', async () => {
    use('empty');
    renderRoute('/academia/agenda', { session: 'admin' });

    expect(await screen.findByText('Nenhuma aula agendada.')).toBeInTheDocument();
    expect(panel().getByText('Escolha uma aula na agenda.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Agendar aula' })).toBeEnabled();
  });

  it('says a class is gone when the address names none', async () => {
    await open('admin', scheduledClassPath('00000000-0000-4000-8000-000000000000'));

    expect(panel().getByText('Esta aula já terminou, foi cancelada ou não existe.')).toBeInTheDocument();
  });

  it('tries again after a failure', async () => {
    const user = userEvent.setup();
    use('error');
    renderRoute('/academia/agenda', { session: 'admin' });

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar a agenda.');
    expect(panel().getByText('A agenda não foi carregada.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Agendar aula' })).toBeDisabled();

    use('default');
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('list', { name: 'Agenda de aulas' })).toBeInTheDocument();
  });

  it('turns off what needs Zoom while it is not set up, never a cancellation', async () => {
    use('not-set-up');
    const { user } = await open('admin', scheduledClassPath(brunosId));

    expect(screen.getByText(zoomOff)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Agendar aula' })).toBeDisabled();
    expect(panel().getByRole('button', { name: 'Editar' })).toBeDisabled();

    await user.click(panel().getByRole('button', { name: 'Cancelar aula' }));
    await user.click(dialog('Cancelar a aula «História e cultura»?').getByRole('button', { name: 'Cancelar aula' }));
    expect(await screen.findByText('Aula cancelada.')).toBeInTheDocument();
  });

  it('says why a class’s actions are off on a phone too, where the list is another screen', async () => {
    onAPhone();
    use('not-set-up');
    renderRoute(scheduledClassPath(brunosId), { session: 'admin' });

    expect(await screen.findByRole('button', { name: 'Editar' })).toBeDisabled();
    expect(panel().getByText(zoomOff)).toBeInTheDocument();
  });

  it('tries again from a class’s own screen on a phone', async () => {
    onAPhone();
    const user = userEvent.setup();
    use('error');
    renderRoute(scheduledClassPath(brunosId), { session: 'admin' });

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar a agenda.');
    use('default');
    await user.click(panel().getByRole('button', { name: 'Tentar novamente' }));
    expect(await panel().findByRole('heading', { level: 2, name: 'História e cultura' })).toBeInTheDocument();
    await expectFocusedPageTitle('Agenda de aulas');
  });
});

describe('the chosen class', () => {
  it('leads to its members’ page, and can no longer be changed once it began', async () => {
    const { user } = await open('admin', scheduledClassPath(liveId));

    expect(panel().getByRole('link', { name: 'Ver página da aula' })).toHaveAttribute(
      'href',
      `/academia/aula-ao-vivo/${liveId}`,
    );
    expect(panel().getByText('A aula já começou: não dá mais para editar nem cancelar.')).toBeInTheDocument();
    expect(panel().getAllByRole('button').map((button) => button.textContent)).toEqual(['Encerrar aula']);

    await user.click(within(list()).getByRole('link', { name: /História e cultura/ }));
    expect(panel().getByText('Bruno Lima')).toBeInTheDocument();
    expect(panel().getByText('aulas.bruno@example.com')).toBeInTheDocument();
    expect(panel().getByRole('button', { name: 'Cancelar aula' })).toBeEnabled();
    expect(panel().queryByRole('button', { name: 'Encerrar aula' })).not.toBeInTheDocument();
  });

  it('is opened only by its own teacher, from 15 minutes before the start', async () => {
    const { user } = await open('admin', scheduledClassPath(liveId));
    // Ana's class, seen by an admin.
    expect(panel().queryByText('Iniciar aula')).not.toBeInTheDocument();

    await user.click(within(list()).getByRole('link', { name: /História e cultura/ }));
    const start = panel().getByRole('button', { name: 'Iniciar aula' });
    expect(start).toBeDisabled();
    expect(start).toHaveAccessibleDescription(/^Você pode iniciar a partir de \d{1,2} \w{3} · \d{1,2}h\d{2}\.$/);
  });

  it('leads its teacher to the room, and can be ended by them too', async () => {
    await open('teacher', scheduledClassPath(liveId));

    expect(panel().getByRole('link', { name: 'Iniciar aula' })).toHaveAttribute('href', classRoomPath(liveId));
    expect(panel().getByRole('button', { name: 'Encerrar aula' })).toBeEnabled();
  });

  it('cannot be opened nor ended while Zoom is not set up', async () => {
    use('not-set-up');
    await open('teacher', scheduledClassPath(liveId));

    expect(panel().getByRole('button', { name: 'Iniciar aula' })).toBeDisabled();
    expect(panel().getByRole('button', { name: 'Encerrar aula' })).toBeDisabled();
  });

  it('keeps focus when it begins and takes «Editar» away', async () => {
    const { queryClient } = await open('admin', scheduledClassPath(brunosId));

    panel().getByRole('button', { name: 'Editar' }).focus();
    act(() => {
      queryClient.setQueryData<Schedule>(scheduleKey, (data) =>
        data === undefined
          ? data
          : {
              ...data,
              liveClasses: data.liveClasses.map((item) => (item.id === brunosId ? { ...item, status: 'live' } : item)),
            },
      );
    });

    expect(await panel().findByRole('button', { name: 'Encerrar aula' })).toBeInTheDocument();
    expect(panel().getByRole('heading', { level: 2, name: 'História e cultura' })).toHaveFocus();
  });

  it('may have no teacher', async () => {
    const { user } = await open('admin', scheduledClassPath(noTeacherId));

    expect(panel().getByText('Sem professor')).toBeInTheDocument();
    expect(panel().queryByText('Conta no Zoom')).not.toBeInTheDocument();
    await user.click(panel().getByRole('button', { name: 'Editar' }));
    expect(dialog('Editar aula').getByText('Esta aula não tem professor.')).toBeInTheDocument();
    // Its length from before is kept as one more choice.
    expect(dialog('Editar aula').getByLabelText('Duração')).toHaveDisplayValue('50 min');
  });
});

describe('«Agendar aula»', () => {
  it('schedules for the teacher an admin chooses, whose e-mail follows the choice', async () => {
    const { router, user } = await open();
    const requests = recordRequests(schedulePaths.schedule);

    await user.click(screen.getByRole('button', { name: 'Agendar aula' }));
    const form = dialog('Agendar aula');
    expect(form.getByLabelText('Título da aula')).toHaveFocus();
    expect(form.getByLabelText('Professor')).toHaveDisplayValue('Bruno Lima');
    expect(form.getByLabelText('E-mail no Zoom')).toHaveValue('aulas.bruno@example.com');
    await user.selectOptions(form.getByLabelText('Professor'), 'Ana Souza');
    expect(form.getByLabelText('E-mail no Zoom')).toHaveValue('ana.souza@example.com');

    await user.type(form.getByLabelText('Título da aula'), '  Leitura de laudos ');
    await user.selectOptions(form.getByLabelText('Duração'), '1 h 30 min');
    const start = startsAtOf(defaultStart(Date.now()));
    await user.click(form.getByRole('button', { name: 'Agendar' }));

    expect(await screen.findByText('Aula agendada.')).toBeInTheDocument();
    await expect(requests[0]?.json()).resolves.toEqual({
      title: 'Leitura de laudos',
      startsAt: start,
      durationMinutes: 90,
      hostId: anaId,
      zoomEmail: 'ana.souza@example.com',
    });
    const created = schedule(admin).liveClasses.find(({ title }) => title === 'Leitura de laudos');
    expect(router.state.location.pathname).toBe(scheduledClassPath(created?.id ?? ''));
    expect(panel().getByRole('heading', { level: 2, name: 'Leitura de laudos' })).toBeInTheDocument();
  });

  it('schedules a teacher’s own class, which names nobody', async () => {
    const { user } = await open('teacher');
    const requests = recordRequests(schedulePaths.schedule);

    await user.click(screen.getByRole('button', { name: 'Agendar aula' }));
    const form = dialog('Agendar aula');
    expect(form.queryByLabelText('Professor')).not.toBeInTheDocument();
    expect(form.getByText('ana.souza@example.com')).toBeInTheDocument();
    expect(form.getByText(/Para mudar, fale com um admin/)).toBeInTheDocument();
    await user.type(form.getByLabelText('Título da aula'), 'Poda');
    await user.click(form.getByRole('button', { name: 'Agendar' }));

    expect(await screen.findByText('Aula agendada.')).toBeInTheDocument();
    await expect(requests[0]?.json()).resolves.toEqual({
      title: 'Poda',
      startsAt: startsAtOf(defaultStart(Date.now())),
      durationMinutes: 60,
    });
  });

  it('never sends a teacher who left the list behind it, nor their e-mail', async () => {
    const { queryClient, user } = await open();
    const requests = recordRequests(schedulePaths.schedule);

    await user.click(screen.getByRole('button', { name: 'Agendar aula' }));
    const form = dialog('Agendar aula');
    await user.type(form.getByLabelText('Título da aula'), 'Poda');
    await user.selectOptions(form.getByLabelText('Professor'), 'Ana Souza');
    act(() => {
      queryClient.setQueryData<Schedule>(scheduleKey, (data) =>
        data === undefined ? data : { ...data, teachers: data.teachers.filter(({ id }) => id !== anaId) },
      );
    });

    await waitFor(() => {
      expect(form.getByLabelText('E-mail no Zoom')).toHaveValue('aulas.bruno@example.com');
    });
    expect(form.getByLabelText('Professor')).toHaveDisplayValue('Bruno Lima');
    await user.click(form.getByRole('button', { name: 'Agendar' }));
    expect(await screen.findByText('Aula agendada.')).toBeInTheDocument();
    await expect(requests[0]?.json()).resolves.toMatchObject({ hostId: brunoId, zoomEmail: 'aulas.bruno@example.com' });
  });

  it('never brings back who left the agenda before the answer', async () => {
    let answer: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      answer = resolve;
    });
    const { router, user } = await open();
    server.use(
      http.post(schedulePaths.schedule, async () => {
        await held;
        return fixtureResponse(created);
      }),
    );

    await user.click(screen.getByRole('button', { name: 'Agendar aula' }));
    const form = dialog('Agendar aula');
    await user.type(form.getByLabelText('Título da aula'), 'Poda');
    await user.click(form.getByRole('button', { name: 'Agendar' }));
    await act(() => router.navigate('/academia'));
    await expectFocusedPageTitle('Academia OG');
    answer();

    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(router.state.location.pathname).toBe('/academia');
  });

  it('is not sent with a field wrong, and moves nothing to say it', async () => {
    const { user } = await open();
    const requests = recordRequests(schedulePaths.schedule);

    await user.click(screen.getByRole('button', { name: 'Agendar aula' }));
    const box = screen.getByRole('dialog', { name: 'Agendar aula' });
    const before = layoutShape(box);
    const form = within(box);
    setStart(form, '2026-01-10', '19:00');
    await user.clear(form.getByLabelText('E-mail no Zoom'));
    await user.click(form.getByRole('button', { name: 'Agendar' }));

    const tooSoon = 'Escolha um horário a pelo menos 10 minutos de agora.';
    expect(form.getByLabelText('Título da aula')).toHaveFocus();
    expect(form.getByLabelText('Título da aula')).toHaveAccessibleDescription('Informe o título da aula.');
    expect(form.getByLabelText('Data')).toHaveAccessibleDescription(tooSoon);
    expect(form.getByLabelText('Horário (de Brasília)')).toHaveAccessibleDescription(tooSoon);
    expect(form.getByLabelText('E-mail no Zoom')).toHaveAccessibleDescription(/Informe o e-mail\./);
    expectStableLayout(box, before);
    expect(requests).toHaveLength(0);
  });

  it.each([
    ['another class of the teacher then', 'Ana Souza', undefined, 'O professor já tem uma aula nesse horário.'],
    ['an e-mail of another teacher', 'Ana Souza', 'aulas.bruno@example.com', 'Este e-mail do Zoom já é de outro professor.'],
    ['an e-mail Zoom does not know', 'Ana Souza', 'fora@example.com', 'Este e-mail não é um usuário da conta Zoom da OG Lab.'],
    [
      'another e-mail while a class is on',
      'Ana Souza',
      'nova@example.com',
      'O professor tem aula marcada com outro e-mail do Zoom. Espere a aula terminar ou cancele.',
    ],
  ])('keeps the dialog open and says why: %s', async (_case, teacher, email, message) => {
    const { user } = await open();

    await user.click(screen.getByRole('button', { name: 'Agendar aula' }));
    const box = screen.getByRole('dialog', { name: 'Agendar aula' });
    const form = within(box);
    await user.type(form.getByLabelText('Título da aula'), 'Poda');
    await user.selectOptions(form.getByLabelText('Professor'), teacher);
    if (email === undefined) {
      // Ana's running class ends in 70 minutes.
      const soon = brasiliaInstant(Date.now() + 30 * 60_000);
      setStart(form, soon.slice(0, 10), soon.slice(11, 16));
    } else {
      await user.clear(form.getByLabelText('E-mail no Zoom'));
      await user.type(form.getByLabelText('E-mail no Zoom'), email);
    }
    const before = layoutShape(box);
    await user.click(form.getByRole('button', { name: 'Agendar' }));

    await waitFor(() => {
      expect(form.getAllByRole('alert').map((alert) => alert.textContent)).toContainEqual(
        expect.stringContaining(message),
      );
    });
    await waitFor(() => {
      expectStableLayout(box, before);
    });
    expect(form.getByLabelText('Título da aula')).toHaveValue('Poda');
  });
});

describe('«Editar aula»', () => {
  async function edit() {
    const opened = await open('admin', scheduledClassPath(brunosId));
    await opened.user.click(panel().getByRole('button', { name: 'Editar' }));
    return { ...opened, form: dialog('Editar aula') };
  }

  it('saves the class with the version it was read at, its start as it came', async () => {
    const before = schedule(admin).liveClasses.find(({ id }) => id === brunosId);
    const requests = recordRequests(schedulePaths.liveClass(brunosId));
    const { user, form } = await edit();

    expect(form.getByText(/Para trocar o professor, cancele a aula e agende outra/)).toBeInTheDocument();
    await user.clear(form.getByLabelText('Título da aula'));
    await user.type(form.getByLabelText('Título da aula'), 'Cultura e mercado');
    await user.click(form.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Aula salva.')).toBeInTheDocument();
    await expect(requests[0]?.json()).resolves.toEqual({
      title: 'Cultura e mercado',
      startsAt: before?.startsAt,
      durationMinutes: 60,
      expectedVersion: 2,
    });
    expect(panel().getByRole('heading', { level: 2, name: 'Cultura e mercado' })).toBeInTheDocument();
  });

  it('moves the class to another day', async () => {
    const { user, form } = await edit();
    const day = brasiliaInstant(Date.now() + 10 * dayMs).slice(0, 10);

    setStart(form, day, '20:15');
    await user.click(form.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Aula salva.')).toBeInTheDocument();
    expect(schedule(admin).liveClasses.find(({ id }) => id === brunosId)?.startsAt).toBe(`${day}T20:15:00-03:00`);
  });

  it('never overwrites what someone else changed meanwhile', async () => {
    const { user, form } = await edit();
    const requests = recordRequests(schedulePaths.liveClass(brunosId));
    const current = schedule(admin).liveClasses.find(({ id }) => id === brunosId);
    updateClass(admin, brunosId, { title: 'De outro admin', startsAt: current?.startsAt ?? '', durationMinutes: 60 }, 2);

    await user.click(form.getByRole('button', { name: 'Salvar' }));

    const refusal = 'Alguém mudou esta aula enquanto você editava. Feche, confira e edite de novo.';
    expect(await form.findByText(refusal)).toBeInTheDocument();
    // The list behind it is read again, and the dialog still holds the version it opened with.
    expect(await screen.findByRole('heading', { level: 2, name: 'De outro admin' })).toBeInTheDocument();
    await user.click(form.getByRole('button', { name: 'Salvar' }));
    expect(await form.findByText(refusal)).toBeInTheDocument();
    await expect(requests[1]?.json()).resolves.toMatchObject({ expectedVersion: 2 });
    expect(schedule(admin).liveClasses.find(({ id }) => id === brunosId)?.title).toBe('De outro admin');
  });

  it('keeps its message when the class is gone, and then sends focus to «Agendar aula»', async () => {
    const { user, form } = await edit();
    cancelClass(admin, brunosId);

    await user.click(form.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => {
      expect(panel().getByText('Esta aula já terminou, foi cancelada ou não existe.')).toBeInTheDocument();
    });
    expect(form.getByText('Esta aula não existe mais. A lista foi atualizada.')).toBeInTheDocument();

    await user.click(form.getByRole('button', { name: 'Cancelar' }));
    expect(screen.getByRole('button', { name: 'Agendar aula' })).toHaveFocus();
  });
});

describe('«Cancelar aula»', () => {
  it('asks first, then takes the class away', async () => {
    const { user } = await open('admin', scheduledClassPath(brunosId));

    await user.click(panel().getByRole('button', { name: 'Cancelar aula' }));
    const question = dialog('Cancelar a aula «História e cultura»?');
    expect(question.getByRole('button', { name: 'Voltar' })).toHaveFocus();
    expect(question.getByText(/Os alunos não recebem aviso por e-mail/)).toBeInTheDocument();
    await user.click(question.getByRole('button', { name: 'Cancelar aula' }));

    expect(await screen.findByText('Aula cancelada.')).toBeInTheDocument();
    expect(within(list()).queryByRole('link', { name: /História e cultura/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Agendar aula' })).toHaveFocus();
    await waitFor(() => {
      expect(panel().getByRole('heading', { level: 2, name: 'Conversa com especialistas' })).toBeInTheDocument();
    });
  });

  it('keeps the class when the schedule does not answer', async () => {
    server.use(http.delete(schedulePaths.liveClass(brunosId), () => fixtureResponse(scheduleError)));
    const { user } = await open('admin', scheduledClassPath(brunosId));

    await user.click(panel().getByRole('button', { name: 'Cancelar aula' }));
    const question = dialog('Cancelar a aula «História e cultura»?');
    await user.click(question.getByRole('button', { name: 'Cancelar aula' }));

    expect(
      await question.findByText('Não foi possível concluir agora. Tente de novo em instantes.'),
    ).toBeInTheDocument();
    await user.click(question.getByRole('button', { name: 'Voltar' }));
    expect(within(list()).getByRole('link', { name: /História e cultura/ })).toBeInTheDocument();
  });

  it('says the class was already gone, and does not claim it when no answer came', async () => {
    server.use(http.delete(schedulePaths.liveClass(brunosId), () => HttpResponse.error(), { once: true }));
    const { user } = await open('admin', scheduledClassPath(brunosId));

    await user.click(panel().getByRole('button', { name: 'Cancelar aula' }));
    const question = dialog('Cancelar a aula «História e cultura»?');
    await user.click(question.getByRole('button', { name: 'Cancelar aula' }));
    expect(await question.findByText(/^A resposta não chegou\./)).toBeInTheDocument();

    server.use(http.delete(schedulePaths.liveClass(brunosId), () => fixtureResponse(notFound)));
    await user.click(question.getByRole('button', { name: 'Cancelar aula' }));
    expect(await question.findByText('Esta aula não existe mais. A lista foi atualizada.')).toBeInTheDocument();
  });
});

describe('a class already gone, on a phone', () => {
  it('sends focus to the page’s title, since «Agendar aula» is on another screen', async () => {
    onAPhone();
    const user = userEvent.setup();
    renderRoute(scheduledClassPath(brunosId), { session: 'admin' });

    await user.click(await screen.findByRole('button', { name: 'Cancelar aula' }));
    const question = dialog('Cancelar a aula «História e cultura»?');
    cancelClass(admin, brunosId);
    await user.click(question.getByRole('button', { name: 'Cancelar aula' }));
    expect(await question.findByText('Esta aula não existe mais. A lista foi atualizada.')).toBeInTheDocument();
    await waitFor(() => {
      expect(panel().getByText('Esta aula já terminou, foi cancelada ou não existe.')).toBeInTheDocument();
    });

    await user.click(question.getByRole('button', { name: 'Voltar' }));
    await expectFocusedPageTitle('Agenda de aulas');
  });
});

describe('«Encerrar aula»', () => {
  async function ask(person: 'admin' | 'teacher' = 'admin') {
    const { user } = await open(person, scheduledClassPath(liveId));

    await user.click(panel().getByRole('button', { name: 'Encerrar aula' }));
    return { user, question: within(screen.getByRole('dialog', { name: /^Encerrar a aula «.+»\?$/ })) };
  }

  it('asks first, then ends the class for everyone, also another teacher’s for an admin', async () => {
    const requests = recordRequests(schedulePaths.end(liveId));
    const { user, question } = await ask();

    expect(question.getByRole('button', { name: 'Voltar' })).toHaveFocus();
    expect(
      question.getByText('A aula termina agora para todos e sai da agenda. Não dá para abrir de novo.'),
    ).toBeInTheDocument();
    expect(requests).toHaveLength(0);
    await user.click(question.getByRole('button', { name: 'Encerrar aula' }));

    expect(await screen.findByText('Aula encerrada.')).toBeInTheDocument();
    expect(requests.map(({ method }) => method)).toEqual(['POST']);
    expect(within(list()).queryByText('Ao vivo')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Agendar aula' })).toHaveFocus();
  });

  it('keeps the class when Zoom does not answer, to be ended again', async () => {
    use('zoom-error');
    const { user, question } = await ask('teacher');

    await user.click(question.getByRole('button', { name: 'Encerrar aula' }));
    expect(
      await question.findByText('O Zoom não respondeu. Nada mudou na agenda. Tente de novo em instantes.'),
    ).toBeInTheDocument();
    expect(within(list()).getByText('Ao vivo')).toBeInTheDocument();

    use('default');
    await user.click(question.getByRole('button', { name: 'Encerrar aula' }));
    expect(await screen.findByText('Aula encerrada.')).toBeInTheDocument();
  });

  it('says so when the class was already over', async () => {
    server.use(http.post(schedulePaths.end(liveId), () => fixtureResponse(notFound)));
    const { user, question } = await ask();

    await user.click(question.getByRole('button', { name: 'Encerrar aula' }));
    expect(await question.findByText('Esta aula não existe mais. A lista foi atualizada.')).toBeInTheDocument();
  });
});
