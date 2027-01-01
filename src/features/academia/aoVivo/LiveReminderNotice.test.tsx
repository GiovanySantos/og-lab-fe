import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';

import { recordRequests } from '../../../test/authMocks';
import { renderRoute } from '../../../test/renderRoute';
import { server } from '../../../test/server';
import { academyKeys } from '../api/academyQueries';
import type { LiveSummary } from '../api/liveSummaryContract';
import { LiveReminderNotice } from './LiveReminderNotice';
import { noticeStorageKey } from './liveNotices';

const classId = 'lc-3f9a1c2b7d4e';

const waiting: LiveSummary = {
  now: null,
  upcoming: [
    {
      id: classId,
      title: 'Plantão de dúvidas: Floração',
      teacher: { nickname: 'prof_ana' },
      startsAt: '2027-01-08T22:00:00Z',
      durationMinutes: 90,
      capacity: 30,
      reminded: true,
    },
  ],
  notifyNext: false,
  canSchedule: false,
};

const opened: LiveSummary = {
  ...waiting,
  now: {
    id: classId,
    title: 'Plantão de dúvidas: Floração',
    teacher: { nickname: 'prof_ana' },
    startedAt: '2027-01-08T22:00:00Z',
    endsAt: '2027-01-08T23:30:00Z',
    people: 4,
    capacity: 30,
    sample: [{ nickname: 'prof_ana' }],
  },
  upcoming: [],
};

let answer: LiveSummary = waiting;

/** The summary as og-lab-be sends it: each class with its course id, which the app does not keep. */
function onTheWire(summary: LiveSummary) {
  return {
    ...summary,
    now: summary.now === null ? null : { ...summary.now, courseId: null },
    upcoming: summary.upcoming.map((item) => ({ ...item, courseId: null })),
  };
}

const routeTable = (enabled = true) => [
  {
    path: '*',
    element: (
      <>
        <p>Página</p>
        <LiveReminderNotice enabled={enabled} />
      </>
    ),
  },
];

beforeEach(() => {
  localStorage.removeItem(noticeStorageKey);
  answer = waiting;
  server.use(http.get('/academy/live', () => HttpResponse.json(onTheWire(answer), { headers: { 'Cache-Control': 'no-store' } })));
});

async function readAgain(queryClient: ReturnType<typeof renderRoute>['queryClient'], next: LiveSummary) {
  answer = next;
  await act(async () => {
    await queryClient.refetchQueries({ queryKey: academyKeys.live() });
  });
}

describe('LiveReminderNotice', () => {
  it('says a reminded class started and leads into its room', async () => {
    const user = userEvent.setup();
    const { queryClient, router } = renderRoute('/', { routeTable: routeTable() });

    await waitFor(() => {
      expect(queryClient.getQueryData(academyKeys.live())).toEqual(waiting);
    });
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    await readAgain(queryClient, opened);

    const notice = await screen.findByRole('region', { name: 'Sua aula começou' });

    expect(notice).toHaveTextContent('Plantão de dúvidas: Floração');
    expect(screen.getByRole('status')).toHaveTextContent('Sua aula começou: Plantão de dúvidas: Floração.');
    await user.click(screen.getByRole('link', { name: 'Entrar na sala' }));
    expect(router.state.location.pathname).toBe(`/academia/ao-vivo/${classId}`);
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('closes for good on «Fechar aviso»', async () => {
    const user = userEvent.setup();
    const { queryClient } = renderRoute('/', { routeTable: routeTable() });

    await waitFor(() => {
      expect(queryClient.getQueryData(academyKeys.live())).toEqual(waiting);
    });
    await readAgain(queryClient, opened);
    await user.click(await screen.findByRole('button', { name: 'Fechar aviso' }));
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    await readAgain(queryClient, { ...opened, canSchedule: true });
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('is not drawn over the class’s own room, and remembers across pages', async () => {
    localStorage.setItem(
      noticeStorageKey,
      JSON.stringify({ reminded: [classId], notifyNext: false, known: [classId], dismissed: [], notice: null }),
    );
    answer = opened;
    renderRoute(`/academia/ao-vivo/${classId}`, { routeTable: routeTable() });

    await waitFor(() => {
      expect(JSON.parse(localStorage.getItem(noticeStorageKey) ?? '{}')).toHaveProperty('notice.classId', classId);
    });
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('tells the class scheduled after «Me avise da próxima»', async () => {
    answer = { ...waiting, upcoming: [], notifyNext: true };
    const { queryClient } = renderRoute('/', { routeTable: routeTable() });

    await waitFor(() => {
      expect(queryClient.getQueryData(academyKeys.live())).toHaveProperty('notifyNext', true);
    });
    await readAgain(queryClient, { ...waiting, upcoming: waiting.upcoming.map((item) => ({ ...item, reminded: false })) });

    const notice = await screen.findByRole('region', { name: 'Nova aula ao vivo marcada' });

    expect(notice).toHaveTextContent('Plantão de dúvidas: Floração · sexta-feira, 8 de janeiro às 19:00');
    expect(screen.getByRole('link', { name: 'Ver na Academia' })).toHaveAttribute('href', '/academia');
  });

  it('says another class started after «Me avise da próxima»', async () => {
    answer = { ...waiting, upcoming: [], notifyNext: true };
    const { queryClient } = renderRoute('/', { routeTable: routeTable() });

    await waitFor(() => {
      expect(queryClient.getQueryData(academyKeys.live())).toHaveProperty('notifyNext', true);
    });
    await readAgain(queryClient, opened);
    expect(await screen.findByRole('region', { name: 'Uma aula ao vivo começou' })).toBeInTheDocument();
  });

  it('asks nothing while the Academia is not available', async () => {
    const requests = recordRequests('/academy/live');
    renderRoute('/', { routeTable: routeTable(false) });

    expect(await screen.findByText('Página')).toBeInTheDocument();
    expect(requests).toHaveLength(0);
  });
});
