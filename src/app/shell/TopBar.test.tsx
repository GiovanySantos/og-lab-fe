import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import { renderRoute } from '../../test/renderRoute';
// Loaded up front, so the lazy route of «Cargos» resolves at once.
import '../../features/gestao/people/PeoplePage';
import { testUser } from '../../test/testAuthClient';
import { expectFocusedPageTitle } from '../../test/pageTitle';
import { type NavigationArea, navigationAreas } from './navigation';
import { TopBar } from './TopBar';

const menuAreas = [
  'Início',
  'Academia OG',
  'Discussões',
  'Diários',
  'Comunidade',
  'Parceiros',
  'Canais',
  'Biblioteca',
];

function renderTopBar() {
  const rendered = renderRoute('/academia');
  const banner = screen.getByRole('banner');
  return { ...rendered, banner, menu: within(banner).getByRole('navigation', { name: 'Principal' }) };
}

/** The areas' list, the menu's first; the session group follows the rule. */
function areaItems(menu: HTMLElement) {
  const [areas] = within(menu).getAllByRole('list');
  if (areas === undefined) {
    throw new Error('The menu has no list of areas');
  }
  return within(areas).getAllByRole('listitem');
}

describe('TopBar', () => {
  it('holds the OG LAB logo, the side menu and, after it in Tab order, the account menu', () => {
    const { banner, menu } = renderTopBar();

    expect(within(banner).getByText('OG LAB')).toBeInTheDocument();
    expect(banner.children).toHaveLength(3);
    expect(banner.children[1]).toBe(menu);
    expect(banner.lastElementChild).toContainElement(within(banner).getByRole('button', { name: 'Conta' }));
  });

  it('marks Academia OG as the current page', () => {
    const { menu } = renderTopBar();

    expect(within(menu).getByRole('link', { name: 'Academia OG' })).toHaveAttribute('aria-current', 'page');
  });

  it('lists the areas of the new map, in order, each with its icon hidden from screen readers', () => {
    const { menu } = renderTopBar();
    const items = areaItems(menu);

    expect(items.map((item) => item.textContent)).toEqual(menuAreas);
    for (const item of items) {
      const icon = item.querySelector('svg');
      expect(icon).toHaveAttribute('aria-hidden', 'true');
      expect(icon).toHaveAttribute('stroke-width', '1.8');
    }
  });

  it('has no «Eventos» nor «Curadoria» in the menu', () => {
    const { banner } = renderTopBar();

    expect(within(banner).queryByText('Eventos')).not.toBeInTheDocument();
    expect(within(banner).queryByText('Curadoria')).not.toBeInTheDocument();
  });

  it('links every built area, and shows an area not built as text marked "Em breve", never as a link or button', () => {
    const { menu } = renderTopBar();

    expect(within(menu).queryByText('Em breve')).not.toBeInTheDocument();
    expect(within(menu).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['/', '/academia', '/discussoes', '/diarios', '/comunidade', '/parceiros', '/canais', '/biblioteca']);

    expect(within(menu).getAllByRole('button')).toHaveLength(1);

    // Every area of the app is built now: a hand-made list with one that is not shows how it reads.
    const areas: readonly NavigationArea[] = [...navigationAreas, { label: 'Área nova', to: null, icon: 'academy' }];
    render(
      <MemoryRouter initialEntries={['/']}>
        <TopBar areas={areas} />
      </MemoryRouter>,
    );
    const [, withUnbuilt] = screen.getAllByRole('navigation', { name: 'Principal' });
    const item = within(withUnbuilt ?? menu).getByText('Área nova').closest('li');
    expect(within(withUnbuilt ?? menu).getAllByText('Em breve')).toHaveLength(1);
    expect(item).toHaveTextContent('Área novaEm breve');
    expect(item?.querySelector('a, button, [tabindex]')).toBeNull();
  });

  it('names every item for screen readers while the menu is collapsed', () => {
    const { menu } = renderTopBar();

    expect(menu).not.toHaveAttribute('data-expanded');
    for (const area of menuAreas) {
      expect(within(menu).getByText(area).closest('.sr-only')).not.toBeNull();
    }
    expect(within(menu).getByRole('link', { name: 'Academia OG' })).toBeInTheDocument();
    expect(within(menu).getByRole('button', { name: 'Sair' })).toBeInTheDocument();
  });

  it('puts «Sair» after a rule, described by who is signed in, read as «Conectado como»', () => {
    const { menu } = renderTopBar();
    const signOut = within(menu).getByRole('button', { name: 'Sair' });

    expect(signOut).toHaveAttribute('type', 'button');
    expect(signOut).toHaveAccessibleDescription(`Conectado como ${testUser.email}`);
    expect(within(menu).getByText(testUser.email)).toHaveTextContent(`Conectado como ${testUser.email}`);
    expect(within(menu).getByText('Conectado como')).toHaveClass('sr-only');
    expect(signOut.closest('ul')?.previousElementSibling).toHaveAttribute('aria-hidden', 'true');
  });

  it('lets the keyboard stop on Início, Academia OG, Discussões, Diários, Comunidade, Parceiros, Canais and Biblioteca, then on «Sair»', async () => {
    const user = userEvent.setup();
    const { menu } = renderTopBar();
    const pageTitle = screen.getByRole('heading', { level: 1, name: 'Academia OG' });

    // The page's h1 takes focus on arrival; the menu's order is read from the top of the page.
    expect(pageTitle).toHaveFocus();
    pageTitle.blur();
    await user.tab();
    expect(screen.getByRole('link', { name: 'Pular para o conteúdo' })).toHaveFocus();

    await user.tab();
    expect(within(menu).getByRole('link', { name: 'Início' })).toHaveFocus();

    await user.tab();
    expect(within(menu).getByRole('link', { name: 'Academia OG' })).toHaveFocus();

    await user.tab();
    expect(within(menu).getByRole('link', { name: 'Discussões' })).toHaveFocus();

    await user.tab();
    expect(within(menu).getByRole('link', { name: 'Diários' })).toHaveFocus();

    await user.tab();
    expect(within(menu).getByRole('link', { name: 'Comunidade' })).toHaveFocus();

    await user.tab();
    expect(within(menu).getByRole('link', { name: 'Parceiros' })).toHaveFocus();

    await user.tab();
    expect(within(menu).getByRole('link', { name: 'Canais' })).toHaveFocus();

    await user.tab();
    expect(within(menu).getByRole('link', { name: 'Biblioteca' })).toHaveFocus();

    await user.tab();
    expect(within(menu).getByRole('button', { name: 'Sair' })).toHaveFocus();
  });

  it('shows «Gestão» and «Dados» to an admin only, before «Sair», marked current inside the area', async () => {
    const user = userEvent.setup();
    renderRoute('/gestao/pessoas', { session: 'admin' });
    await expectFocusedPageTitle('Pessoas');
    const menu = within(screen.getByRole('banner')).getByRole('navigation', { name: 'Principal' });
    const gestao = within(menu).getByRole('link', { name: 'Gestão' });

    expect(gestao).toHaveAttribute('href', '/gestao');
    expect(gestao).toHaveAttribute('aria-current', 'page');
    expect(within(menu).getByRole('link', { name: 'Academia OG' })).not.toHaveAttribute('aria-current');
    expect(within(menu).getByRole('link', { name: 'Início' })).not.toHaveAttribute('aria-current');

    screen.getByRole('heading', { level: 1 }).blur();
    // The skip link, then Início, Academia OG, Discussões, Diários, Comunidade, Parceiros, Canais and Biblioteca.
    await user.tab();
    await user.tab();
    await user.tab();
    await user.tab();
    await user.tab();
    await user.tab();
    await user.tab();
    await user.tab();
    await user.tab();
    await user.tab();
    expect(gestao).toHaveFocus();
    await user.tab();
    const dados = within(menu).getByRole('link', { name: 'Dados' });
    expect(dados).toHaveFocus();
    expect(dados).toHaveAttribute('href', '/dados/saude');
    expect(dados).not.toHaveAttribute('aria-current');
    await user.tab();
    expect(within(menu).getByRole('button', { name: 'Sair' })).toHaveFocus();
  });

  it('shows no «Gestão» and no «Dados» link to a student', () => {
    const { menu } = renderTopBar();

    expect(within(menu).queryByRole('link', { name: 'Gestão' })).not.toBeInTheDocument();
    expect(within(menu).queryByRole('link', { name: 'Dados' })).not.toBeInTheDocument();
  });

  it('signs out with «Sair» and lands on /entrar with its notice', async () => {
    const user = userEvent.setup();
    const { menu, router, authClient } = renderTopBar();

    await user.click(within(menu).getByRole('button', { name: 'Sair' }));

    expect(await screen.findByText('Você saiu da sua conta.')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/entrar');
    expect(router.state.location.search).toBe('');
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    expect(await authClient.getAccessToken()).toBeNull();
    // «Sair» is gone, so focus moves to the login h1, read with its notice.
    const loginTitle = await expectFocusedPageTitle('Entrar');
    expect(loginTitle).toHaveAccessibleDescription('Você saiu da sua conta.');
  });
});
