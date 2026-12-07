import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter, type RouteObject } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { apiPathPattern } from '../../lib/apiPaths';
import { expectFocusedPageTitle } from '../../test/pageTitle';
import { v0Routes } from './v0Routes';

const failure = vi.hoisted(() => ({ homeThrows: false }));

vi.mock('../../features/inicio/HomePage', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../features/inicio/HomePage')>();

  return {
    HomePage: () => {
      if (failure.homeThrows) {
        throw new Error('Internal detail that must stay off the screen');
      }
      return <original.HomePage />;
    },
  };
});

const menuAreas = ['Início', 'Academia OG', 'Discussões', 'Diários', 'Comunidade', 'Biblioteca', 'Parceiros'];

/** Every path the router knows, joined with its parents'. */
function routePaths(children: readonly RouteObject[], parent = ''): string[] {
  return children.flatMap((route) => {
    const path = route.path === undefined ? parent : `${parent}/${route.path}`.replace(/\/+/g, '/');
    return [...(route.path === undefined ? [] : [path]), ...routePaths(route.children ?? [], path)];
  });
}

function renderV0(path: string) {
  const fetchSpy = vi.spyOn(globalThis, 'fetch');
  const router = createMemoryRouter(v0Routes, { initialEntries: [path] });

  render(<RouterProvider router={router} />);
  return { router, fetchSpy };
}

afterEach(() => {
  failure.homeThrows = false;
});

describe('the v0 routes', () => {
  it('greets on the home page, with its h1 focused, and calls no backend', async () => {
    const { fetchSpy } = renderV0('/');

    await expectFocusedPageTitle('Olá!');
    expect(document.title).toBe('Início · OGLAB');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('shows every area of the menu as "Em breve", in order, with no link in the navigation', async () => {
    renderV0('/');
    await expectFocusedPageTitle('Olá!');
    const navigation = within(screen.getByRole('banner')).getByRole('navigation', { name: 'Principal' });
    const items = within(navigation).getAllByRole('listitem');

    expect(items.map((item) => item.firstElementChild?.firstElementChild?.textContent)).toEqual(menuAreas);
    expect(within(navigation).getAllByText('Em breve')).toHaveLength(menuAreas.length);
    expect(within(navigation).queryAllByRole('link')).toEqual([]);
  });

  it('shows no session in the bar: no «Sair», no «Gestão» and no e-mail', async () => {
    renderV0('/');
    await expectFocusedPageTitle('Olá!');
    const banner = screen.getByRole('banner');

    expect(within(banner).queryByRole('button')).not.toBeInTheDocument();
    expect(within(banner).queryByText('Sair')).not.toBeInTheDocument();
    expect(within(banner).queryByText('Gestão')).not.toBeInTheDocument();
    expect(within(banner).queryByText(/@/)).not.toBeInTheDocument();
    expect(within(banner).queryByText(/Conectado como/)).not.toBeInTheDocument();
  });

  it('keeps the skip link to the main content', async () => {
    renderV0('/');
    await expectFocusedPageTitle('Olá!');

    expect(screen.getByRole('link', { name: 'Pular para o conteúdo' })).toHaveAttribute('href', '#conteudo');
    expect(screen.getByRole('main')).toHaveAttribute('id', 'conteudo');
  });

  it.each(['/academia', '/entrar', '/gestao', '/endereco-inexistente'])(
    'shows the not-found page for %s, leading back to the home page',
    async (path) => {
      const user = userEvent.setup();
      const { router, fetchSpy } = renderV0(path);

      await expectFocusedPageTitle('Página não encontrada');
      const home = screen.getByRole('link', { name: 'Ir para o início' });
      expect(home).toHaveAttribute('href', '/');
      expect(screen.queryByText('Ir para a Academia OG')).not.toBeInTheDocument();

      await user.click(home);

      await expectFocusedPageTitle('Olá!');
      expect(router.state.location.pathname).toBe('/');
      expect(fetchSpy).not.toHaveBeenCalled();
    },
  );

  it('shows the error page with the home link, never the error text, when a screen fails', async () => {
    // React reports the caught error on the console; the screen is what matters here.
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    failure.homeThrows = true;
    renderV0('/');

    await expectFocusedPageTitle('Algo deu errado');
    expect(screen.getByRole('link', { name: 'Ir para o início' })).toHaveAttribute('href', '/');
    expect(screen.queryByText(/Internal detail/)).not.toBeInTheDocument();
  });

  it('has no path the hosting sends to og-lab-be (/session, /admin, /academy)', () => {
    const proxied = new RegExp(apiPathPattern);
    const paths = routePaths(v0Routes);

    expect(paths).toContain('/*');
    expect(paths.filter((path) => proxied.test(path))).toEqual([]);
  });
});
