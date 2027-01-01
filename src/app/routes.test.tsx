import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import type { RouteObject } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import type { RestoreResult } from '../features/auth/authClient';
import { apiPathPattern } from '../lib/apiPaths';
import { expectFocusedPageTitle } from '../test/pageTitle';
import { renderRoute } from '../test/renderRoute';
import { createFakeAuthClient, createTestAuthClient, testUser } from '../test/testAuthClient';
import { routes } from './routes';

/** Every path the router knows, joined with its parents'. */
function routePaths(children: readonly RouteObject[], parent = ''): string[] {
  return children.flatMap((route) => {
    const path = route.path === undefined ? parent : `${parent}/${route.path}`.replace(/\/+/g, '/');
    return [...(route.path === undefined ? [] : [path]), ...routePaths(route.children ?? [], path)];
  });
}

const menuAreas = ['Início', 'Academia OG', 'Discussões', 'Diários', 'Comunidade', 'Parceiros', 'Canais', 'Biblioteca'];

// The home page's h1, visually hidden: the tiles name themselves (docs/specs/home.md).
const greeting = 'Início';

describe('the app routes and the backend', () => {
  it('has no path the dev proxy and the Worker send to og-lab-be', () => {
    const proxied = new RegExp(apiPathPattern);
    const paths = routePaths(routes);

    expect(paths).toContain('/gestao/pessoas');
    expect(paths.filter((path) => proxied.test(path))).toEqual([]);
  });

  it('routes the Biblioteca in the published app, its reader outside the shell', () => {
    const paths = routePaths(routes);

    expect(paths).toContain('/biblioteca');
    expect(paths).toContain('/biblioteca/:textId/ler/:chapterId?');
    expect(paths).toContain('/biblioteca/:textId/editar/:chapterId?');
  });

  it('routes the Academia OG in the published app, its management inside «Gestão»', () => {
    const paths = routePaths(routes);

    expect(paths).toContain('/academia');
    expect(paths).toContain('/academia/ao-vivo/:classId');
    expect(paths).toContain('/academia/aula-ao-vivo/:id');
    expect(paths).toContain('/gestao/academia');
  });
});

async function signIn(user: UserEvent) {
  await user.type(await screen.findByLabelText('E-mail'), 'ana.souza@example.com');
  await user.type(screen.getByLabelText('Senha'), 'senha');
  await user.click(screen.getByRole('button', { name: 'Entrar' }));
}

describe('the published app, signed in', () => {
  it('greets by name on the home page, with its h1 focused', async () => {
    const { router } = renderRoute('/');

    await expectFocusedPageTitle(greeting);
    expect(document.title).toBe('Início · OGLAB');
    expect(router.state.location.pathname).toBe('/');
  });

  it('links every area in order, «Início» current on the home page, and marks none "Em breve"', async () => {
    renderRoute('/');
    await expectFocusedPageTitle(greeting);
    const navigation = within(screen.getByRole('banner')).getByRole('navigation', { name: 'Principal' });
    const items = within(within(navigation).getAllByRole('list')[0] ?? navigation).getAllByRole('listitem');
    const home = within(navigation).getByRole('link', { name: 'Início' });
    const academia = within(navigation).getByRole('link', { name: 'Academia OG' });
    const discussions = within(navigation).getByRole('link', { name: 'Discussões' });
    const diaries = within(navigation).getByRole('link', { name: 'Diários' });
    const community = within(navigation).getByRole('link', { name: 'Comunidade' });
    const partners = within(navigation).getByRole('link', { name: 'Parceiros' });
    const channels = within(navigation).getByRole('link', { name: 'Canais' });
    const library = within(navigation).getByRole('link', { name: 'Biblioteca' });

    expect(items.map((item) => item.textContent)).toEqual(menuAreas);
    expect(within(navigation).queryByText('Em breve')).not.toBeInTheDocument();
    expect(within(navigation).getAllByRole('link')).toEqual([home, academia, discussions, diaries, community, partners, channels, library]);
    expect(academia).toHaveAttribute('href', '/academia');
    expect(academia).not.toHaveAttribute('aria-current');
    expect(channels).toHaveAttribute('href', '/canais');
    expect(library).toHaveAttribute('href', '/biblioteca');
    expect(discussions).toHaveAttribute('href', '/discussoes');
    expect(diaries).toHaveAttribute('href', '/diarios');
    expect(community).toHaveAttribute('href', '/comunidade');
    expect(community).not.toHaveAttribute('aria-current');
    expect(partners).toHaveAttribute('href', '/parceiros');
    expect(partners).not.toHaveAttribute('aria-current');
    expect(diaries).not.toHaveAttribute('aria-current');
    expect(home).toHaveAttribute('href', '/');
    expect(home).toHaveAttribute('aria-current', 'page');
  });

  it('leads back to the home page from «Início», which is current only there', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/perfil');
    await screen.findByLabelText('Apelido');
    const home = within(screen.getByRole('banner')).getByRole('link', { name: 'Início' });

    expect(home).not.toHaveAttribute('aria-current');
    await user.click(home);

    await expectFocusedPageTitle(greeting);
    expect(router.state.location.pathname).toBe('/');
    expect(home).toHaveAttribute('aria-current', 'page');
  });

  it('shows who is signed in and «Sair», and no «Gestão» to a student', async () => {
    renderRoute('/');
    await expectFocusedPageTitle(greeting);
    const banner = screen.getByRole('banner');

    expect(within(banner).getByText(testUser.email)).toHaveTextContent(`Conectado como ${testUser.email}`);
    expect(within(banner).getByRole('button', { name: 'Sair' })).toBeInTheDocument();
    expect(within(banner).queryByRole('link', { name: 'Gestão' })).not.toBeInTheDocument();
  });

  it('shows «Gestão» to an admin, leading to its panel', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/', { session: 'admin' });
    await expectFocusedPageTitle(greeting);
    const gestao = within(screen.getByRole('banner')).getByRole('link', { name: 'Gestão' });

    expect(gestao).toHaveAttribute('href', '/gestao');
    await user.click(gestao);

    await expectFocusedPageTitle('Gestão');
    expect(router.state.location.pathname).toBe('/gestao');
  });

  it('offers a skip link to the main content', async () => {
    renderRoute('/');
    await expectFocusedPageTitle(greeting);

    expect(screen.getByRole('link', { name: 'Pular para o conteúdo' })).toHaveAttribute('href', '#conteudo');
    expect(screen.getByRole('main')).toHaveAttribute('id', 'conteudo');
  });

  it('shows the not-found page for an unknown path, leading back to the home page', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const { router } = renderRoute('/endereco-inexistente');

    await expectFocusedPageTitle('Página não encontrada');
    const home = screen.getByRole('link', { name: 'Ir para o início' });
    expect(home).toHaveAttribute('href', '/');
    expect(screen.queryByRole('heading', { name: 'Academia OG' })).not.toBeInTheDocument();
    // No area's request: only the shell's own profile, photo, legal standing and operator readings, and the Academia's
    // live summary that the in-app notice of the live classes reads.
    const shellReadings = ['/profile', '/profile/photo', '/profile/legal', '/app-config/legal', '/academy/live'];
    expect(
      fetchSpy.mock.calls
        .map(([input]) => (input instanceof Request ? input.url : input.toString()))
        .filter((url) => !shellReadings.some((reading) => url.endsWith(reading))),
    ).toEqual([]);

    await user.click(home);

    // Focus moves to the new page's h1 after an in-app navigation, never to the body.
    await expectFocusedPageTitle(greeting);
    expect(router.state.location.pathname).toBe('/');
  });

  it('opens the Academia OG from the menu', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/');
    await expectFocusedPageTitle(greeting);

    await user.click(within(screen.getByRole('banner')).getByRole('link', { name: 'Academia OG' }));

    await expectFocusedPageTitle('Academia OG');
    expect(router.state.location.pathname).toBe('/academia');
  });

  it.each([
    ['/entrar', '/', ''],
    ['/entrar?voltar=https%3A%2F%2Fevil.example', '/', ''],
    ['/Entrar/?voltar=%2Fentrar', '/', ''],
    ['/entrar?voltar=%2Fgestao%2Fpessoas%3Fx%3D1', '/gestao/pessoas', '?x=1'],
  ])('sends a signed-in person who opens %s on to %s%s', async (path, pathname, search) => {
    const { router } = renderRoute(path, { session: 'admin' });

    await waitFor(() => {
      expect(router.state.location.pathname).not.toBe('/entrar');
    });
    expect(router.state.location.pathname).toBe(pathname);
    expect(router.state.location.search).toBe(search);
    expect(router.state.historyAction).toBe('REPLACE');
    if (pathname === '/') {
      await expectFocusedPageTitle(greeting);
    }
  });
});

describe('the session guard', () => {
  it.each([
    ['/', ''],
    ['/gestao', '?voltar=%2Fgestao'],
    ['/endereco-inexistente?a=1#b', '?voltar=%2Fendereco-inexistente%3Fa%3D1%23b'],
  ])('sends %s without a session to the login page, replacing it', async (path, search) => {
    const { router } = renderRoute(path, { session: 'signedOut' });

    expect(await screen.findByRole('heading', { level: 1, name: 'Entrar' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/entrar');
    expect(router.state.location.search).toBe(search);
    expect(router.state.historyAction).toBe('REPLACE');
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    expect(screen.queryByText(/Seja bem-vind/)).not.toBeInTheDocument();
  });

  it('shows only «Verificando acesso…» while the session is being restored', () => {
    const authClient = {
      ...createFakeAuthClient(null),
      restore: () => new Promise<RestoreResult>(() => undefined),
    };
    renderRoute('/', { authClient });

    expect(screen.getByRole('status')).toHaveTextContent('Verificando acesso…');
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    // The login page's layout: one main holding the logo and the status.
    expect(within(screen.getByRole('main')).getByText('OG LAB')).toBeInTheDocument();
    expect(screen.getByRole('main')).toContainElement(screen.getByRole('status'));
  });

  it('shows «Verificando acesso…» on the login page in place of the form while restoring', () => {
    const authClient = {
      ...createFakeAuthClient(null),
      restore: () => new Promise<RestoreResult>(() => undefined),
    };
    renderRoute('/entrar', { authClient });

    expect(screen.getByRole('heading', { level: 1, name: 'Entrar' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Verificando acesso…');
    expect(screen.queryByLabelText('E-mail')).not.toBeInTheDocument();
  });

  it('lands on the home page after signing in from /entrar, replacing the login page', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/', { authClient: createTestAuthClient() });

    await signIn(user);

    await expectFocusedPageTitle(greeting);
    expect(router.state.location.pathname).toBe('/');
    expect(router.state.historyAction).toBe('REPLACE');
  });

  it('signs out with «Sair» and shows nothing of the old session on Back', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/');
    await expectFocusedPageTitle(greeting);
    await router.navigate('/endereco-inexistente');
    await expectFocusedPageTitle('Página não encontrada');

    await user.click(within(screen.getByRole('banner')).getByRole('button', { name: 'Sair' }));
    const loginHeading = await screen.findByRole('heading', { level: 1, name: 'Entrar' });
    expect(screen.getByText('Você saiu da sua conta.')).toBeInTheDocument();

    await router.navigate(-1);

    // Back leaves the login page for the private entry, and the guard sends it back.
    await waitFor(() => {
      expect(loginHeading).not.toBeInTheDocument();
    });
    expect(await screen.findByRole('heading', { level: 1, name: 'Entrar' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/entrar');
    expect(screen.queryByText(/Seja bem-vind/)).not.toBeInTheDocument();
  });

  it('shows no notice after a reload of the login page itself', async () => {
    renderRoute('/entrar', { authClient: createTestAuthClient(), startReason: 'initial' });

    expect(await screen.findByLabelText('E-mail')).toBeInTheDocument();
    expect(screen.queryByText(/Sua sessão expirou|Você saiu/)).not.toBeInTheDocument();
  });
});

describe('the Academia OG routes, built but not published', () => {
  it('sends a signed-in person who opens /entrar?voltar=/academia… on to that page', async () => {
    const { router } = renderRoute('/entrar?voltar=%2Facademia%3Fcourses%3Dempty');

    expect(await screen.findByRole('heading', { level: 1, name: 'Academia OG' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/academia');
    expect(router.state.location.search).toBe('?courses=empty');
    expect(router.state.historyAction).toBe('REPLACE');
  });

  it('returns to the page in voltar after signing in, replacing the login page', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/academia?courses=empty', { session: 'signedOut' });

    await signIn(user);

    // Test handlers ignore the dev scenarios, so the default courses come back.
    expect(await screen.findByRole('link', { name: 'Continuar aula' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/academia');
    expect(router.state.location.search).toBe('?courses=empty');
    expect(router.state.historyAction).toBe('REPLACE');
    await expectFocusedPageTitle('Academia OG');
  });

  it('clears the cached queries on «Sair», so Back shows nothing of the old session', async () => {
    const user = userEvent.setup();
    const { router, queryClient } = renderRoute('/academia');
    await screen.findByRole('link', { name: 'Continuar aula' });

    await user.click(within(screen.getByRole('banner')).getByRole('button', { name: 'Sair' }));
    await screen.findByText('Você saiu da sua conta.');
    await router.navigate(-1);

    expect(await screen.findByRole('heading', { level: 1, name: 'Entrar' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Continuar aula' })).toBeNull();
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
  });

  it('after a reload of a private page, shows the expired notice and returns there', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/academia?courses=empty', {
      authClient: createTestAuthClient(),
      startReason: 'expired',
    });

    expect(await screen.findByText('Sua sessão expirou. Entre de novo para continuar.')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?voltar=%2Facademia%3Fcourses%3Dempty');

    await signIn(user);

    expect(await screen.findByRole('link', { name: 'Continuar aula' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/academia');
    expect(router.state.location.search).toBe('?courses=empty');
  });
});
