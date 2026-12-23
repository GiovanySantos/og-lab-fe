import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import diariesDefault from '../../../contracts/diaries/v1/diaries.default.json';
import { publicRoutesFor } from '../../app/publicRoutes';
import { mutationDefaults, queryDefaults } from '../../app/queryClient';
import unavailable from '../../../contracts/diaries/v1/unavailable.json';
import {
  diariesHandlers,
  mockDeleteAs,
  mockEditAs,
  mockPostAs,
  resetMockDiaries,
} from '../../mocks/diariesHandlers';
import { publicDiariesHandlers } from '../../mocks/publicDiariesHandlers';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { diaryPaths } from './api/diariesApi';
import { diaryPath } from './diaryPaths';
import { publicDiaryPaths } from './public/publicDiariesApi';
import { publicDiaryPath } from './public/publicPaths';

const northern = diariesDefault.body.diaries[0]?.id ?? '';
const fixtureOther = 'b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e';

let visibility: DocumentVisibilityState = 'visible';
let requests: string[] = [];

function setVisibility(next: DocumentVisibilityState) {
  visibility = next;
  document.dispatchEvent(new Event('visibilitychange'));
}

/** The changes the open feed asked for. */
const changesAsked = () => requests.filter((url) => new URL(url).pathname.endsWith('/changes'));

async function tick(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], shouldAdvanceTime: true });
  visibility = 'visible';
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
  requests = [];
  server.events.on('request:start', ({ request }) => {
    requests.push(request.url);
  });
  server.use(...diariesHandlers({ diaries: 'default' }));
});

afterEach(() => {
  server.events.removeAllListeners();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function openNorthern() {
  const view = renderRoute(diaryPath(northern));
  const tile = await screen.findByRole('region', { name: 'Northern Lights no armário' });
  const feed = within(tile).getByRole('region', { name: 'Mensagens' });
  await within(feed).findByText(/Semana 3 de vega/);
  return { ...view, tile, feed };
}

describe('an open diary’s feed, kept up to date', () => {
  it('reads the feed’s version before its newest page', async () => {
    await openNorthern();

    const paths = requests.map((url) => new URL(url).pathname);
    const version = paths.indexOf(diaryPaths.changes(northern));
    expect(version).toBeGreaterThanOrEqual(0);
    expect(paths.indexOf(diaryPaths.messages(northern))).toBeGreaterThan(version);
    expect(new URL(requests[version] ?? '').search).toBe('');
  });

  it('shows what another member posts, edits and deletes, and announces what arrived', async () => {
    const { feed } = await openNorthern();
    requests = [];

    mockPostAs(northern, 'zion', 'Chegou agora, direto de outro navegador.');
    mockEditAs(fixtureOther, 'Qual substrato? Editado lá fora.');
    await tick(5_000);

    expect(await within(feed).findByText('Chegou agora, direto de outro navegador.')).toBeInTheDocument();
    expect(within(feed).getByText('Qual substrato? Editado lá fora.')).toBeInTheDocument();
    expect(within(feed).getByText('1 nova mensagem.')).toBeInTheDocument();
    expect(changesAsked()).toHaveLength(1);
    expect(new URL(changesAsked()[0] ?? '').searchParams.get('since')).toBe('0');
    // Read as it arrives, so the diary keeps no gold dot.
    expect(requests.some((url) => new URL(url).pathname === diaryPaths.read(northern))).toBe(true);

    mockDeleteAs(fixtureOther);
    await tick(5_000);
    await waitFor(() => {
      expect(within(feed).queryByText('Qual substrato? Editado lá fora.')).not.toBeInTheDocument();
    });
    expect(new URL(changesAsked()[1] ?? '').searchParams.get('since')).toBe('2');
  });

  it('does not repeat the reader’s own message when its change arrives', async () => {
    const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    const { tile, feed } = await openNorthern();

    await user.type(within(tile).getByRole('textbox'), 'Minha própria mensagem');
    await user.click(within(tile).getByRole('button', { name: 'Enviar' }));
    expect(await within(feed).findByText('Minha própria mensagem')).toBeInTheDocument();
    await tick(5_000);
    await waitFor(() => {
      expect(changesAsked().length).toBeGreaterThan(0);
    });

    expect(within(feed).getAllByText('Minha própria mensagem')).toHaveLength(1);
    expect(within(feed).queryByText(/nova mensagem/)).not.toBeInTheDocument();
  });

  it('asks less often as the feed stays quiet', async () => {
    await openNorthern();
    requests = [];

    await tick(120_000);
    const quick = changesAsked().length;
    expect(quick).toBeGreaterThanOrEqual(20);
    await tick(60_000);
    expect(changesAsked().length - quick).toBeLessThanOrEqual(4);
  });

  it('asks nothing while the page is hidden, and at once when it shows again', async () => {
    await openNorthern();
    requests = [];

    act(() => {
      setVisibility('hidden');
    });
    await tick(60_000);
    expect(changesAsked()).toHaveLength(0);

    mockPostAs(northern, 'zion', 'Enquanto a aba estava escondida.');
    act(() => {
      setVisibility('visible');
    });
    await tick(10);
    expect(await screen.findByText('Enquanto a aba estava escondida.')).toBeInTheDocument();
    expect(changesAsked()).toHaveLength(1);
  });

  it('reads the feed again when the changes cannot be listed', async () => {
    const { feed } = await openNorthern();

    for (let index = 0; index < 101; index += 1) {
      mockPostAs(northern, 'zion', `Mensagem em lote ${String(index + 1)}.`);
    }
    requests = [];
    await tick(5_000);

    expect(await within(feed).findByText('Mensagem em lote 101.')).toBeInTheDocument();
    expect(requests.some((url) => new URL(url).pathname === diaryPaths.messages(northern))).toBe(true);
  });

  it('stops and says so when the diary is deleted elsewhere', async () => {
    const { tile } = await openNorthern();

    resetMockDiaries('empty');
    await tick(5_000);

    expect(await within(tile).findByText('Este diário não existe mais ou você não tem acesso a ele.')).toBeInTheDocument();
    requests = [];
    await tick(120_000);
    expect(changesAsked()).toHaveLength(0);
  });

  it('waits a minute after a failure, then carries on', async () => {
    const { feed } = await openNorthern();
    let failures = 1;

    server.use(
      http.get(diaryPaths.changes(northern), () => {
        if (failures > 0) {
          failures -= 1;
          return HttpResponse.json(unavailable.body, { status: 503 });
        }
        return undefined;
      }),
    );
    mockPostAs(northern, 'zion', 'Depois da falha.');
    await tick(5_000);
    requests = [];
    await tick(30_000);
    expect(changesAsked()).toHaveLength(0);
    await tick(31_000);

    expect(await within(feed).findByText('Depois da falha.')).toBeInTheDocument();
  });

  it('keeps the reader’s place when a message arrives below, and offers to show it', async () => {
    const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    const { feed } = await openNorthern();
    const region = feed;

    Object.defineProperty(region, 'scrollHeight', { configurable: true, value: 2_000 });
    Object.defineProperty(region, 'clientHeight', { configurable: true, value: 400 });
    act(() => {
      region.scrollTop = 100;
      region.dispatchEvent(new Event('scroll'));
    });

    mockPostAs(northern, 'zion', 'Lá embaixo, sem rolar a tela.');
    await tick(5_000);
    await within(feed).findByText('Lá embaixo, sem rolar a tela.');

    expect(region.scrollTop).toBe(100);
    await user.click(within(feed).getByRole('button', { name: 'Novas mensagens' }));
    expect(region.scrollTop).toBe(2_000);
    expect(within(feed).queryByRole('button', { name: 'Novas mensagens' })).not.toBeInTheDocument();
  });
});

describe('a public diary’s feed, kept up to date', () => {
  beforeEach(() => {
    server.use(...publicDiariesHandlers('default'));
  });

  async function openPublic() {
    // The public app as `PublicApp` mounts it: a query cache and the public routes, nothing else.
    const router = createMemoryRouter(publicRoutesFor(true), { initialEntries: [publicDiaryPath(northern)] });
    const queryClient = new QueryClient({ defaultOptions: { queries: { ...queryDefaults, retry: false }, mutations: mutationDefaults } });
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    const feed = await screen.findByRole('region', { name: 'Mensagens' });
    await within(feed).findByText(/Semana 3 de vega/);
    return feed;
  }

  it('shows new messages through the public route alone', async () => {
    const feed = await openPublic();
    requests = [];

    mockPostAs(northern, 'zion', 'Novidade pública.');
    await tick(5_000);

    expect(await within(feed).findByText('Novidade pública.')).toBeInTheDocument();
    expect(within(feed).getByText('1 nova mensagem.')).toBeInTheDocument();
    expect(changesAsked().map((url) => new URL(url).pathname)).toEqual([publicDiaryPaths.changes(northern)]);
  });

  it('says the diary is not found once it is gone', async () => {
    await openPublic();

    resetMockDiaries('empty');
    await tick(5_000);

    expect(await screen.findByText('Diário não encontrado.')).toBeInTheDocument();
  });
});
