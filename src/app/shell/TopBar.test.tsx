import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { renderRoute } from '../../test/renderRoute';
// Loaded up front, so the lazy route of «Cargos» resolves at once.
import '../../features/gestao/roles/RolesPage';
import { testUser } from '../../test/testAuthClient';
import { expectFocusedPageTitle } from '../../test/pageTitle';

const menuAreas = [
  'Início',
  'Academia OG',
  'Discussões',
  'Diários',
  'Comunidade',
  'Biblioteca',
  'Parceiros',
];
const unbuiltAreas = menuAreas.filter((area) => area !== 'Academia OG');

function renderTopBar() {
  const rendered = renderRoute('/academia');
  return { ...rendered, banner: screen.getByRole('banner') };
}

describe('TopBar', () => {
  it('marks Academia OG as the current page', () => {
    const { banner } = renderTopBar();
    const navigation = within(banner).getByRole('navigation', { name: 'Principal' });

    expect(within(navigation).getByRole('link', { name: 'Academia OG' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('lists the areas of the new map, in order', () => {
    const { banner } = renderTopBar();
    const navigation = within(banner).getByRole('navigation', { name: 'Principal' });
    const items = within(navigation).getAllByRole('listitem');

    // Each item's first line is its name; the second, under an unbuilt area, is "Em breve".
    expect(items.map((item) => item.firstElementChild?.firstElementChild?.textContent)).toEqual(
      menuAreas,
    );
  });

  it('has no «Eventos» nor «Curadoria» in the menu', () => {
    const { banner } = renderTopBar();

    expect(within(banner).queryByText('Eventos')).not.toBeInTheDocument();
    expect(within(banner).queryByText('Curadoria')).not.toBeInTheDocument();
  });

  it('shows the areas not built as text marked "Em breve", never as links or buttons', () => {
    const { banner } = renderTopBar();

    for (const area of unbuiltAreas) {
      expect(within(banner).getByText(area)).toBeInTheDocument();
    }
    expect(within(banner).getAllByText('Em breve')).toHaveLength(unbuiltAreas.length);
    for (const area of unbuiltAreas) {
      expect(within(banner).getByText(area).parentElement).toHaveTextContent(`${area}Em breve`);
    }
    expect(within(banner).getAllByRole('link')).toHaveLength(1);
    expect(within(banner).getByRole('link')).toHaveAttribute('href', '/academia');
    expect(within(banner).getAllByRole('button')).toHaveLength(1);
  });

  it('shows who is signed in, read as «Conectado como», and a «Sair» button', () => {
    const { banner } = renderTopBar();

    expect(within(banner).getByText(testUser.email)).toHaveTextContent(
      `Conectado como ${testUser.email}`,
    );
    expect(within(banner).getByText('Conectado como')).toHaveClass('sr-only');
    expect(within(banner).getByRole('button', { name: 'Sair' })).toHaveAttribute('type', 'button');
  });

  it('lets the keyboard stop on Academia OG, then on «Sair»', async () => {
    const user = userEvent.setup();
    const { banner } = renderTopBar();
    const pageTitle = screen.getByRole('heading', { level: 1, name: 'Academia OG' });

    // The page's h1 takes focus on arrival; the bar's order is read from the top of the page.
    expect(pageTitle).toHaveFocus();
    pageTitle.blur();
    await user.tab();
    expect(screen.getByRole('link', { name: 'Pular para o conteúdo' })).toHaveFocus();

    await user.tab();
    expect(within(banner).getByRole('link', { name: 'Academia OG' })).toHaveFocus();

    await user.tab();
    expect(within(banner).getByRole('button', { name: 'Sair' })).toHaveFocus();
  });

  it('shows «Gestão» to an admin only, before «Sair», marked current inside the area', async () => {
    const user = userEvent.setup();
    renderRoute('/gestao/cargos', { session: 'admin' });
    await expectFocusedPageTitle('Cargos');
    const banner = screen.getByRole('banner');
    const gestao = within(banner).getByRole('link', { name: 'Gestão' });

    expect(gestao).toHaveAttribute('href', '/gestao');
    expect(gestao).toHaveAttribute('aria-current', 'page');

    screen.getByRole('heading', { level: 1 }).blur();
    await user.tab();
    await user.tab();
    await user.tab();
    expect(gestao).toHaveFocus();
    await user.tab();
    expect(within(banner).getByRole('button', { name: 'Sair' })).toHaveFocus();
  });

  it('shows no «Gestão» link to a student', () => {
    const { banner } = renderTopBar();

    expect(within(banner).queryByRole('link', { name: 'Gestão' })).not.toBeInTheDocument();
  });

  it('signs out with «Sair» and lands on /entrar with its notice', async () => {
    const user = userEvent.setup();
    const { banner, router, authClient } = renderTopBar();

    await user.click(within(banner).getByRole('button', { name: 'Sair' }));

    expect(await screen.findByText('Você saiu da sua conta.')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/entrar');
    expect(router.state.location.search).toBe('');
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    expect(await authClient.getAccessToken()).toBeNull();
    // «Sair» is gone, so focus moves to the login h1, read with its notice.
    const loginTitle = screen.getByRole('heading', { level: 1, name: 'Entrar' });
    expect(loginTitle).toHaveFocus();
    expect(loginTitle).toHaveAccessibleDescription('Você saiu da sua conta.');
  });
});
