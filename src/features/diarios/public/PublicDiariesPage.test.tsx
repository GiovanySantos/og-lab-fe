import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import diariesDefault from '../../../../contracts/diaries/v1/diaries.default.json';
import publicDiariesDefault from '../../../../contracts/diaries/v1/public-diaries.default.json';
import { publicRoutes } from '../../../app/publicRoutes';
import { mutationDefaults, queryDefaults } from '../../../app/queryClient';
import { resetMockDiaries } from '../../../mocks/diariesHandlers';
import { type PublicDiariesScenario, publicDiariesHandlers } from '../../../mocks/publicDiariesHandlers';
import { server } from '../../../test/server';
import { publicDiaryPaths } from './publicDiariesApi';
import { readOnlyNote } from './PublicDiaryPanel';
import { publicDiaryPath } from './publicPaths';

const northern = diariesDefault.body.diaries[0]?.id ?? '';
/** «Primeiro indoor do Cobalo»: members only. */
const membersOnly = diariesDefault.body.diaries[1]?.id ?? '';

/** Every request the page sends, as the network sees it. */
function recordEveryRequest(): Request[] {
  const requests: Request[] = [];
  const listener = ({ request }: { readonly request: Request }) => {
    requests.push(request.clone());
  };
  server.events.on('request:start', listener);
  return requests;
}

/** The public app as `PublicApp` mounts it: a query cache and the public routes, nothing else. */
function renderPublic(path: string, scenario: PublicDiariesScenario = 'default') {
  if (scenario !== 'default') {
    server.use(...publicDiariesHandlers(scenario));
  }
  const router = createMemoryRouter(publicRoutes, { initialEntries: [path] });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { ...queryDefaults, retry: false }, mutations: mutationDefaults },
  });

  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router };
}

function usePhone() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

/** The links on the page: only the public list and public diaries may be among them. */
function expectOnlyPublicLinks() {
  const hrefs = screen.queryAllByRole('link').map((link) => link.getAttribute('href') ?? '');
  for (const href of hrefs) {
    expect(href).toMatch(/^\/public\/diaries(\/[0-9a-f-]+)?$/);
  }
  return hrefs;
}

class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = [];
  disconnected = false;

  constructor(private readonly callback: (entries: { readonly isIntersecting: boolean }[]) => void) {
    FakeIntersectionObserver.instances.push(this);
  }

  observe() {
    return undefined;
  }

  disconnect() {
    this.disconnected = true;
  }

  static reach() {
    for (const observer of FakeIntersectionObserver.instances.filter((item) => !item.disconnected)) {
      observer.callback([{ isIntersecting: true }]);
    }
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  server.events.removeAllListeners('request:start');
  FakeIntersectionObserver.instances = [];
});

describe('the public diaries', () => {
  it('lists only public diaries and opens the first beside the list, read-only', async () => {
    renderPublic('/public/diaries');

    const list = await screen.findByRole('list', { name: 'Lista de diários públicos' });
    // The list renders before the redirect to the first diary marks its row; a slow runner can read it in between.
    await waitFor(() => {
      expect(within(list).getByRole('link', { name: /Northern Lights no armário/ })).toHaveAttribute('aria-current', 'page');
    });
    expect(within(list).queryByText('Primeiro indoor do Cobalo')).not.toBeInTheDocument();
    expect(within(list).getByRole('link', { name: /@aninha · 09\/12\/2026/ })).toBeInTheDocument();

    const tile = await screen.findByRole('region', { name: 'Northern Lights no armário' });
    const feed = within(tile).getByRole('region', { name: 'Mensagens' });
    expect(await within(feed).findByText('Que vigor! Qual substrato você usou nesse ciclo?')).toBeInTheDocument();
    // Day dividers always as dd/mm/aaaa, HH:MM on each bubble.
    expect(within(feed).getByText('07/12/2026')).toBeInTheDocument();
    expect(within(feed).getAllByText(/^\d{2}:\d{2}$/).length).toBeGreaterThan(0);
    expect(within(tile).getByText(readOnlyNote)).toBeInTheDocument();
    expect(screen.getByText('OG LAB')).not.toHaveAttribute('href');

    // Nothing to write with and nothing to act on.
    expect(screen.queryByRole('textbox', { name: 'Mensagem' })).not.toBeInTheDocument();
    for (const name of ['Denunciar', 'Editar', 'Apagar', 'Fixar no início', 'Configurações do diário', 'Apagar diário', 'Novo diário', 'Entrar', 'Conta']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
      expect(screen.queryByRole('link', { name })).not.toBeInTheDocument();
    }
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(document.title).toBe('Northern Lights no armário · Diários públicos · OGLAB');
  });

  it('calls only the public routes, with no credentials and no member request', async () => {
    const requests = recordEveryRequest();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const user = userEvent.setup();
    renderPublic('/public/diaries');

    await screen.findByText('Que vigor! Qual substrato você usou nesse ciclo?');
    await user.click(screen.getByRole('link', { name: /Zion: solo vivo/ }));
    await screen.findByText('Vendo sementes, chama no privado que eu passo o contato.');
    await user.type(screen.getByRole('searchbox', { name: 'Buscar diários públicos' }), 'zion');
    await screen.findByRole('link', { name: /Zion: solo vivo/ });
    await waitFor(() => {
      expect(requests.some((request) => new URL(request.url).search === '?q=zion')).toBe(true);
    });

    expect(requests.length).toBeGreaterThan(3);
    for (const request of requests) {
      const url = new URL(request.url);
      expect(request.method).toBe('GET');
      expect(url.origin).toBe(window.location.origin);
      expect(url.pathname).toMatch(/^\/diaries\/public(\/[0-9a-f-]+(\/(messages|changes))?)?$/);
      expect(request.headers.get('Authorization')).toBeNull();
      expect(request.headers.get('Cookie')).toBeNull();
    }
    // As the page asked for them: no cookie may go, whatever the browser holds.
    expect(fetchSpy.mock.calls.length).toBe(requests.length);
    for (const [, init] of fetchSpy.mock.calls) {
      expect(init?.credentials).toBe('omit');
      expect(init?.redirect).toBe('error');
      expect(new Headers(init?.headers).has('Authorization')).toBe(false);
    }
  });

  it('has no link but between the list and a diary', async () => {
    renderPublic('/public/diaries');

    await screen.findByText('Que vigor! Qual substrato você usou nesse ciclo?');
    const hrefs = expectOnlyPublicLinks();
    expect(hrefs).toContain(publicDiaryPath(northern));
  });

  it('shows the feed as text only: no HTML, no link out of a message', async () => {
    server.use(
      http.get(`${publicDiaryPaths.list}/:id/messages`, () =>
        HttpResponse.json({
          messages: [
            {
              id: 'f1e2d3c4-b5a6-4978-8a9b-0c1d2e3f4a5b',
              author: { nickname: 'zion' },
              text: '<b>negrito</b> <img src=x onerror=alert(1)> veja https://exemplo.com/canal',
              createdAt: '2026-12-08T12:00:00.000Z',
              editedAt: null,
            },
          ],
          nextBefore: null,
        }),
      ),
    );
    renderPublic(publicDiaryPath(northern));

    const feed = await screen.findByRole('region', { name: 'Mensagens' });
    expect(
      await within(feed).findByText('<b>negrito</b> <img src=x onerror=alert(1)> veja https://exemplo.com/canal'),
    ).toBeInTheDocument();
    expect(feed.querySelector('b, img, a')).toBeNull();
    expectOnlyPublicLinks();
  });

  it('keeps a 20-character nickname on one line, cut with an ellipsis rather than broken', async () => {
    resetMockDiaries('default', 'many');
    renderPublic(publicDiaryPath(northern));

    const feed = await screen.findByRole('region', { name: 'Mensagens' });
    const nickname = (await within(feed).findAllByText('@umapelidobemcomprido'))[0];
    expect(nickname).toHaveClass('truncate');
    expect(nickname).not.toHaveClass('wrap-anywhere');
    expect(nickname).toHaveAttribute('title', '@umapelidobemcomprido');
  });

  it('searches the list as the visitor types', async () => {
    const user = userEvent.setup();
    renderPublic('/public/diaries');

    const list = () => screen.getByRole('list', { name: 'Lista de diários públicos' });
    await screen.findByRole('list', { name: 'Lista de diários públicos' });
    await user.type(screen.getByRole('searchbox', { name: 'Buscar diários públicos' }), 'jack');
    await waitFor(() => {
      expect(within(list()).getAllByRole('link')).toHaveLength(1);
    });
    expect(within(list()).getByRole('link', { name: /Orgânico na varanda/ })).toBeInTheDocument();

    await user.clear(screen.getByRole('searchbox', { name: 'Buscar diários públicos' }));
    await user.type(screen.getByRole('searchbox', { name: 'Buscar diários públicos' }), 'nada assim');
    expect(await screen.findByText('Nenhum diário encontrado para "nada assim".')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Limpar busca' }));
    expect(await screen.findByRole('link', { name: /Northern Lights no armário/ })).toBeInTheDocument();
  });

  it('says a members-only, unknown or malformed diary is not found, all alike', async () => {
    for (const id of [membersOnly, '00000000-0000-4000-8000-00000000ffff', 'nao-e-um-id']) {
      const view = renderPublic(publicDiaryPath(id));
      expect(await screen.findByText('Diário não encontrado.')).toBeInTheDocument();
      expect(screen.queryByText('Primeiro indoor do Cobalo', { selector: 'h2' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
      expectOnlyPublicLinks();
      view.router.dispose();
      document.body.innerHTML = '';
    }
  });

  it('shows the not-found page for any other address under /public, linking only to the list', async () => {
    for (const path of ['/public', '/public/', '/public/diarios', '/public/diaries/x/y', '/public/entrar']) {
      const view = renderPublic(path);
      expect(await screen.findByRole('heading', { level: 1, name: 'Página não encontrada' })).toBeInTheDocument();
      expect(expectOnlyPublicLinks()).toEqual(['/public/diaries']);
      view.router.dispose();
      document.body.innerHTML = '';
    }
  });

  it('shows the empty list, and a list that failed or was rate limited', async () => {
    const user = userEvent.setup();
    const empty = renderPublic('/public/diaries', 'empty');
    expect(await screen.findByText('Nenhum diário público ainda.')).toBeInTheDocument();
    expect(screen.getByText('Nenhum diário aberto.')).toBeInTheDocument();
    empty.router.dispose();
    document.body.innerHTML = '';

    const limited = renderPublic('/public/diaries', 'rate-limited');
    expect(await screen.findByText('Muitas visitas seguidas. Aguarde um minuto e tente de novo.')).toBeInTheDocument();
    limited.router.dispose();
    document.body.innerHTML = '';

    renderPublic('/public/diaries', 'error');
    expect(await screen.findByText('Não foi possível carregar os diários.')).toBeInTheDocument();
    server.use(...publicDiariesHandlers('default'));
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('region', { name: 'Northern Lights no armário' })).toBeInTheDocument();
  });

  it('loads the next page of a long list as it scrolls', async () => {
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
    renderPublic('/public/diaries', 'many');

    const list = await screen.findByRole('list', { name: 'Lista de diários públicos' });
    expect(within(list).getAllByRole('link')).toHaveLength(20);
    expect(screen.getByText('20 diários, role para ver mais')).toBeInTheDocument();
    FakeIntersectionObserver.reach();
    await waitFor(() => {
      expect(within(list).getAllByRole('link')).toHaveLength(40);
    });
  });

  it('shows a diary whose feed failed, with a retry', async () => {
    const user = userEvent.setup();
    server.use(http.get(`${publicDiaryPaths.list}/:id/messages`, () => HttpResponse.json({ error: 'x' }, { status: 503 })));
    renderPublic(publicDiaryPath(northern));

    expect(await screen.findByText('Não foi possível carregar as mensagens.')).toBeInTheDocument();
    server.resetHandlers();
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByText('Que vigor! Qual substrato você usou nesse ciclo?')).toBeInTheDocument();
  });

  it('keeps the list and a diary as separate screens on a phone', async () => {
    usePhone();
    const user = userEvent.setup();
    renderPublic('/public/diaries');

    await user.click(await screen.findByRole('link', { name: /Northern Lights no armário/ }));
    const tile = await screen.findByRole('region', { name: 'Northern Lights no armário' });
    expect(screen.queryByRole('list', { name: 'Lista de diários públicos' })).not.toBeInTheDocument();
    expect(within(tile).getByText(readOnlyNote)).toBeInTheDocument();
    expectOnlyPublicLinks();

    await user.click(within(tile).getByRole('link', { name: 'Diários públicos' }));
    expect(await screen.findByRole('list', { name: 'Lista de diários públicos' })).toBeInTheDocument();
  });

  it('reads the fixture’s public list exactly', async () => {
    renderPublic('/public/diaries');
    const first = publicDiariesDefault.body.diaries[0];
    expect(await screen.findByRole('link', { name: new RegExp(first?.title ?? '') })).toBeInTheDocument();
  });
});
