import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import type { RouteObject } from 'react-router';
import { describe, expect, it } from 'vitest';

import type { RestoreResult } from '../features/auth/authClient';
import { apiPathPattern } from '../lib/apiPaths';
import { renderRoute } from '../test/renderRoute';
import { createFakeAuthClient, createTestAuthClient } from '../test/testAuthClient';
import { routes } from './routes';

/** Every path the router knows, joined with its parents'. */
function routePaths(children: readonly RouteObject[], parent = ''): string[] {
  return children.flatMap((route) => {
    const path = route.path === undefined ? parent : `${parent}/${route.path}`.replace(/\/+/g, '/');
    return [...(route.path === undefined ? [] : [path]), ...routePaths(route.children ?? [], path)];
  });
}

describe('the app routes and the backend', () => {
  it('has no path the dev proxy and hosting send to og-lab-be (/session, /admin, /academy)', () => {
    const proxied = new RegExp(apiPathPattern);
    const paths = routePaths(routes);

    expect(paths).toContain('/gestao/pessoas');
    expect(paths.filter((path) => proxied.test(path))).toEqual([]);
  });
});

async function signIn(user: UserEvent) {
  await user.type(await screen.findByLabelText('E-mail'), 'ana.souza@example.com');
  await user.type(screen.getByLabelText('Senha'), 'senha');
  await user.click(screen.getByRole('button', { name: 'Entrar' }));
}

describe('app routes', () => {
  it('redirects / to /academia', async () => {
    const { router } = renderRoute('/');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Academia OG' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/academia');
  });

  it('offers a skip link to the main content', () => {
    renderRoute('/academia');

    expect(screen.getByRole('link', { name: 'Pular para o conteúdo' })).toHaveAttribute(
      'href',
      '#conteudo',
    );
    expect(screen.getByRole('main')).toHaveAttribute('id', 'conteudo');
  });

  it('shows a page in Portuguese for an unknown address', async () => {
    renderRoute('/endereco-inexistente');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Página não encontrada' }),
    ).toHaveFocus();
    expect(screen.getByRole('link', { name: 'Ir para a Academia OG' })).toHaveAttribute(
      'href',
      '/academia',
    );
  });

  it('moves focus to the new page h1 after an in-app navigation, never to the body', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/endereco-inexistente');

    await user.click(await screen.findByRole('link', { name: 'Ir para a Academia OG' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Academia OG' })).toHaveFocus();
    expect(router.state.location.pathname).toBe('/academia');
  });
});

describe('the session guard', () => {
  it.each([
    ['/', ''],
    ['/academia', '?voltar=%2Facademia'],
    ['/academia?courses=empty#aulas', '?voltar=%2Facademia%3Fcourses%3Dempty%23aulas'],
    ['/endereco-inexistente', '?voltar=%2Fendereco-inexistente'],
  ])('sends %s without a session to the login page, replacing it', async (path, search) => {
    const { router } = renderRoute(path, { session: 'signedOut' });

    expect(await screen.findByRole('heading', { level: 1, name: 'Entrar' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/entrar');
    expect(router.state.location.search).toBe(search);
    expect(router.state.historyAction).toBe('REPLACE');
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    expect(screen.queryByText('Academia OG')).not.toBeInTheDocument();
  });

  it('shows only «Verificando acesso…» while the session is being restored', () => {
    const authClient = {
      ...createFakeAuthClient(null),
      restore: () => new Promise<RestoreResult>(() => undefined),
    };
    renderRoute('/academia', { authClient });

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

  it.each([
    ['/entrar', '/academia', ''],
    ['/entrar?voltar=%2Facademia%3Fcourses%3Dempty', '/academia', '?courses=empty'],
    ['/entrar?voltar=https%3A%2F%2Fevil.example', '/academia', ''],
    ['/Entrar/?voltar=%2Fentrar', '/academia', ''],
  ])('sends a signed-in person who opens %s on to %s%s', async (path, pathname, search) => {
    const { router } = renderRoute(path);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Academia OG' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(pathname);
    expect(router.state.location.search).toBe(search);
    expect(router.state.historyAction).toBe('REPLACE');
  });

  it('returns to the page in voltar after signing in, replacing the login page', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/academia?courses=empty', { session: 'signedOut' });

    await signIn(user);

    // Test handlers ignore the dev scenarios, so the default courses come back.
    expect(await screen.findAllByRole('article')).not.toHaveLength(0);
    expect(router.state.location.pathname).toBe('/academia');
    expect(router.state.location.search).toBe('?courses=empty');
    expect(router.state.historyAction).toBe('REPLACE');
    expect(screen.getByRole('heading', { level: 1, name: 'Academia OG' })).toHaveFocus();
  });

  it('shows nothing of the old session on Back after «Sair»', async () => {
    const user = userEvent.setup();
    const { router, queryClient } = renderRoute('/academia');
    await screen.findAllByRole('article');
    await router.navigate('/academia?liveClasses=default');
    await screen.findAllByRole('article');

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
    expect(router.state.location.search).toBe('');
    expect(screen.queryAllByRole('article')).toHaveLength(0);
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
  });

  it('after a reload of a private page, shows the expired notice and returns there', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/academia?courses=empty', {
      authClient: createTestAuthClient(),
      startReason: 'expired',
    });

    expect(
      await screen.findByText('Sua sessão expirou. Entre de novo para continuar.'),
    ).toBeInTheDocument();
    expect(router.state.location.search).toBe('?voltar=%2Facademia%3Fcourses%3Dempty');

    await signIn(user);

    expect(await screen.findAllByRole('article')).not.toHaveLength(0);
    expect(router.state.location.pathname).toBe('/academia');
    expect(router.state.location.search).toBe('?courses=empty');
  });

  it('shows no notice after a reload of the login page itself', async () => {
    renderRoute('/entrar', { authClient: createTestAuthClient(), startReason: 'initial' });

    expect(await screen.findByLabelText('E-mail')).toBeInTheDocument();
    expect(screen.queryByText(/Sua sessão expirou|Você saiu/)).not.toBeInTheDocument();
  });
});
