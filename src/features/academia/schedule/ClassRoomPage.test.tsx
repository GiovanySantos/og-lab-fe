import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import notStartable from '../../../../contracts/academy/v1/live-class-schedule.not-startable.json';
import start from '../../../../contracts/academy/v1/live-class-schedule.start.json';
import notFound from '../../../../contracts/academy/v1/not-found.json';
import { anaId, brunoId, makeMockTeacher } from '../../../mocks/mockDirectory';
import { type ScheduleScenario, scheduleHandlers } from '../../../mocks/scheduleHandlers';
import { brasiliaInstant, updateClass } from '../../../mocks/scheduleStore';
import { fixtureResponse } from '../../../mocks/sessionHandlers';
import { recordRequests } from '../../../test/authMocks';
import { expectStableLayout, layoutShape } from '../../../test/layoutStability';
import { countRequests, fakeMeetingFactory } from '../../../test/liveHelpers';
import { expectFocusedPageTitle } from '../../../test/pageTitle';
import { renderRoute } from '../../../test/renderRoute';
import { server } from '../../../test/server';
import { accessKeys } from '../../access/accessApi';
import type { MyAccess } from '../../access/accessContract';
import { classRoomPath, scheduledClassPath } from '../academiaPaths';
import { schedulePaths, scheduleKey } from './scheduleApi';
import type { Schedule } from './scheduleContract';
// Loaded up front, so the lazy routes resolve at once.
import './ClassRoomPage';
import './SchedulePage';

/** The mock's classes: Ana's, running; Bruno's, in two days. */
const anasId = '7c000001-3333-4333-8333-000000000001';
const brunosId = '7c000001-3333-4333-8333-000000000002';
const anasTitle = 'Conversa com especialistas';
const gone = 'Esta aula já terminou, foi cancelada ou não é sua.';
const startPath = schedulePaths.start(anasId);

const region = () => screen.getByRole('region', { name: 'Sala da aula' });
const heading = () => within(region()).getByRole('heading', { level: 2, name: new RegExp(anasTitle) });
const status = () => within(region()).getByRole('status');
const stand = () => document.querySelector('[data-fake-room]');
const leaveDialog = () => within(screen.getByRole('dialog', { name: 'Sair da aula?' }));

/** Ana's page, as a teacher, with a meeting client the test drives. */
async function openRoomPage(path = classRoomPath(anasId)) {
  makeMockTeacher(anaId);
  const user = userEvent.setup();
  const meeting = fakeMeetingFactory();
  const rendered = renderRoute(path, { meetingClient: meeting.factory });

  await screen.findByRole('region', { name: 'Sala da aula' });
  return { ...rendered, user, meeting };
}

async function enter() {
  const opened = await openRoomPage();

  await opened.user.click(await screen.findByRole('button', { name: 'Abrir a sala' }));
  await waitFor(() => {
    expect(stand()).toBeInTheDocument();
  });
  return opened;
}

function use(scenario: ScheduleScenario) {
  server.use(...scheduleHandlers({ schedule: scenario }));
}

function onAPhone() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(hover: none) and (pointer: coarse)',
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('a class’s room, before it opens', () => {
  it('asks for nothing until the click, then hands the entry to the room as its host', async () => {
    const starts = countRequests('post', startPath);
    const { meeting, user } = await openRoomPage();
    const button = await screen.findByRole('button', { name: 'Abrir a sala' });

    await expectFocusedPageTitle('Sala da aula');
    expect(document.title).toContain(anasTitle);
    expect(status()).toHaveTextContent(/^A aula abre aqui no site\./);
    expect(starts()).toBe(0);

    await user.click(button);
    await waitFor(() => {
      expect(stand()).toHaveFocus();
    });
    expect(starts()).toBe(1);
    expect(meeting.requests).toHaveLength(1);
    expect(meeting.requests[0]).toMatchObject({ view: 'component', start: { zak: start.body.start.zak } });
    expect(meeting.requests[0]).not.toHaveProperty('join');
    expect(status()).toHaveTextContent('Conectando à sala…');
    expect(within(region()).queryByRole('button')).not.toBeInTheDocument();
  });

  it('keeps the entry out of the caches, the address and the page', async () => {
    const { queryClient, router } = await enter();
    const kept = JSON.stringify([
      queryClient.getQueryCache().getAll().map(({ state }) => state),
      queryClient.getMutationCache().getAll().map(({ state }) => state),
      router.state.location,
      Object.entries(localStorage),
      Object.entries(sessionStorage),
      document.body.innerHTML,
    ]);

    for (const secret of [start.body.start.zak, start.body.start.signature, start.body.start.passcode]) {
      expect(kept).not.toContain(secret);
    }
  });

  it('is the not-found page for a member, with no request', async () => {
    const requests = recordRequests(schedulePaths.schedule);
    renderRoute(classRoomPath(anasId));

    await expectFocusedPageTitle('Página não encontrada');
    expect(requests).toHaveLength(0);
  });

  it('is nobody else’s, an admin included', async () => {
    renderRoute(classRoomPath(anasId), { session: 'admin' });

    expect(await screen.findByText(gone)).toBeInTheDocument();
    expect(within(region()).queryByRole('button')).not.toBeInTheDocument();
    expect(within(region()).getByRole('link', { name: 'Agenda de aulas' })).toHaveAttribute(
      'href',
      scheduledClassPath(anasId),
    );
  });

  it('says from when it may open', async () => {
    renderRoute(classRoomPath(brunosId), { session: 'admin' });

    expect(await screen.findByRole('button', { name: 'Abrir a sala' })).toBeDisabled();
    expect(status()).toHaveTextContent(/^Você pode iniciar a partir de \d{1,2} \w{3} · \d{1,2}h\d{2}\.$/);
  });

  it('opens from 15 minutes before the start', async () => {
    const moved = updateClass(
      { id: brunoId, isAdmin: true },
      brunosId,
      { title: 'História e cultura', startsAt: brasiliaInstant(Date.now() + 14 * 60_000), durationMinutes: 60 },
      2,
    );
    expect(moved.ok).toBe(true);
    renderRoute(classRoomPath(brunosId), { session: 'admin' });

    expect(await screen.findByRole('button', { name: 'Abrir a sala' })).toBeEnabled();
    expect(within(region()).getByText('Agendada')).toBeInTheDocument();
  });

  it('is off while Zoom is not set up', async () => {
    use('not-set-up');
    await openRoomPage();

    expect(await screen.findByRole('button', { name: 'Abrir a sala' })).toBeDisabled();
    expect(status()).toHaveTextContent('O Zoom ainda não foi configurado. Fale com a equipe.');
  });

  it('reads the schedule again after a failure', async () => {
    use('error');
    const { user } = await openRoomPage();

    await waitFor(() => {
      expect(within(region()).getByRole('alert')).toHaveTextContent('Não foi possível carregar a aula.');
    });
    use('default');
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    expect(await screen.findByRole('button', { name: 'Abrir a sala' })).toBeEnabled();
    expect(heading()).toHaveFocus();
  });
});

describe('a start that fails', () => {
  it('shows why without moving anything, with focus still on the button', async () => {
    const { user } = await openRoomPage();
    const button = await screen.findByRole('button', { name: 'Abrir a sala' });
    const before = layoutShape(region());

    server.use(http.post(startPath, () => fixtureResponse(notStartable)));
    await user.click(button);

    await waitFor(() => {
      expect(within(region()).getByRole('alert')).toHaveTextContent(
        'Ainda não dá para iniciar: a sala abre 15 minutos antes do horário.',
      );
    });
    expectStableLayout(region(), before);
    expect(button).toHaveFocus();
    expect(button).toHaveAccessibleName('Abrir a sala');
    expect(stand()).toBeNull();
  });

  it('says the class is gone on a 404, with focus on the title', async () => {
    const { user } = await openRoomPage();
    const button = await screen.findByRole('button', { name: 'Abrir a sala' });

    server.use(http.post(startPath, () => fixtureResponse(notFound)));
    await user.click(button);

    await waitFor(() => {
      expect(status()).toHaveTextContent(gone);
    });
    expect(button).not.toBeInTheDocument();
    expect(heading()).toHaveFocus();
  });

  it('says when another class of theirs is still open at Zoom', async () => {
    const { meeting } = await enter();

    act(() => {
      meeting.current().emit('other-meeting-running');
    });
    expect(within(region()).getByRole('alert')).toHaveTextContent(
      'Outra aula sua ainda está aberta no Zoom. Encerre-a antes de iniciar esta.',
    );
    expect(heading()).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Abrir a sala' })).toBeEnabled();
  });
});

describe('the open room', () => {
  it('follows Zoom, and offers the way back once it closes', async () => {
    const { meeting, user } = await enter();
    const seen: string[] = [];

    for (const next of ['waiting', 'connected', 'reconnecting'] as const) {
      act(() => {
        meeting.current().emit(next);
      });
      seen.push(status().textContent);
    }
    expect(seen).toEqual([
      'Esperando o Zoom abrir a aula…',
      'A aula está aberta. Para terminar, saia pelos controles da sala e escolha encerrar para todos.',
      'Reconectando…',
    ]);

    act(() => {
      meeting.current().emit('closed');
    });
    expect(status()).toHaveTextContent('Você saiu da sala. Se a aula não acabou, entre de novo.');
    expect(heading()).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Entrar de novo' }));
    await waitFor(() => {
      expect(meeting.clients).toHaveLength(2);
      expect(stand()).toBeInTheDocument();
    });
  });

  it('stays when the class leaves the schedule, which happens at its planned end', async () => {
    const { meeting, queryClient } = await enter();

    act(() => {
      meeting.current().emit('connected');
      queryClient.setQueryData<Schedule>(scheduleKey, (data) => (data === undefined ? data : { ...data, liveClasses: [] }));
    });

    expect(stand()).toBeInTheDocument();
    expect(heading()).toBeInTheDocument();
    expect(meeting.current().leaveCount()).toBe(0);
  });

  it('stays when its teacher loses the right to schedule, and is gone once they leave it', async () => {
    const { meeting, queryClient } = await enter();

    act(() => {
      meeting.current().emit('connected');
      queryClient.setQueryData<MyAccess>(accessKeys.me, (data) =>
        data === undefined
          ? data
          : { ...data, pages: data.pages.map((page) => ({ ...page, actions: page.actions.filter((item) => item === 'view') })) },
      );
    });
    // The query tells the screen a moment later.
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(stand()).toBeInTheDocument();
    expect(meeting.current().leaveCount()).toBe(0);

    act(() => {
      meeting.current().emit('closed');
    });
    await expectFocusedPageTitle('Página não encontrada');
  });

  it('asks before another page of the app closes it', async () => {
    const { meeting, router, user } = await enter();
    const link = within(region()).getByRole('link', { name: 'Agenda de aulas' });

    await user.click(link);
    expect(leaveDialog().getByText(/^Sair não encerra a aula para os alunos\./)).toBeInTheDocument();
    await user.click(leaveDialog().getByRole('button', { name: 'Voltar à sala' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe(classRoomPath(anasId));
    expect(meeting.current().leaveCount()).toBe(0);
    expect(link).toHaveFocus();

    await user.click(link);
    await user.click(leaveDialog().getByRole('button', { name: 'Sair' }));
    await expectFocusedPageTitle('Agenda de aulas');
    expect(router.state.location.pathname).toBe(scheduledClassPath(anasId));
    expect(meeting.current().leaveCount()).toBe(1);
  });

  it('goes on to the page asked for when the room closes under the question', async () => {
    const { meeting, router, user } = await enter();

    await user.click(within(region()).getByRole('link', { name: 'Agenda de aulas' }));
    act(() => {
      meeting.current().emit('closed');
    });

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(scheduledClassPath(anasId));
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('never holds back the end of the session', async () => {
    const { authClient, meeting, router } = await enter();

    const token = (await authClient.getAccessToken()) ?? '';

    act(() => {
      authClient.reportUnauthorized(token);
    });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/entrar');
    });
    expect(meeting.current().leaveCount()).toBe(1);
  });

  it('makes the browser ask before the tab closes, only while it is open', async () => {
    const closing = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    const { meeting } = await openRoomPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir a sala' }));
    await waitFor(() => {
      expect(stand()).toBeInTheDocument();
    });

    expect(closing()).toBe(true);
    act(() => {
      meeting.current().emit('closed');
    });
    expect(closing()).toBe(false);
  });
});

describe('the room on a phone', () => {
  it('covers the screen, and «Sair da sala» asks first', async () => {
    onAPhone();
    const { meeting, user } = await enter();
    const exit = screen.getByRole('button', { name: 'Sair da sala' });

    expect(meeting.requests[0]).toMatchObject({ view: 'client' });
    expect(exit.closest('[inert]')).toBeNull();
    expect(heading().closest('[inert]')).not.toBeNull();

    await user.click(exit);
    expect(screen.getByRole('dialog', { name: 'Sair da aula?' }).closest('[inert]')).toBeNull();
    await user.click(leaveDialog().getByRole('button', { name: 'Voltar à sala' }));
    expect(exit).toHaveFocus();
    expect(meeting.current().leaveCount()).toBe(0);

    await user.click(exit);
    await user.click(leaveDialog().getByRole('button', { name: 'Sair' }));
    expect(meeting.current().leaveCount()).toBe(1);
    expect(document.querySelectorAll('[inert]')).toHaveLength(0);
    expect(heading()).toHaveFocus();
    expect(status()).toHaveTextContent('Você saiu da sala. Se a aula não acabou, entre de novo.');
  });

  it('asks nothing on the next entry when the room closed under the question', async () => {
    onAPhone();
    const { meeting, user } = await enter();

    await user.click(screen.getByRole('button', { name: 'Sair da sala' }));
    act(() => {
      meeting.current().emit('closed');
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Entrar de novo' }));
    await waitFor(() => {
      expect(stand()).toBeInTheDocument();
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
