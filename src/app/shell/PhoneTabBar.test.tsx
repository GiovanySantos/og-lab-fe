import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderRoute } from '../../test/renderRoute';
import { createFakeAuthClient } from '../../test/testAuthClient';
import { type NavigationArea, navigationAreas } from './navigation';
import { PhoneTabBar } from './PhoneTabBar';

/** The phone's layout: `matchMedia` says the pill's query does not match. */
function emulatePhoneLayout() {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query !== '(min-width: 48rem)' }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the phone tab bar', () => {
  it('shows four areas and «Mais» on the window\'s bottom edge, the current one marked', async () => {
    emulatePhoneLayout();
    renderRoute('/diarios');
    const bar = await screen.findByRole('navigation', { name: 'Principal' });

    expect(bar).toHaveClass('fixed', 'inset-x-0', 'bottom-0', 'md:hidden', 'max-md:phone-full:hidden');
    expect(within(bar).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Início', 'Diários', 'Discussões', 'Comunidade', 'Mais']);
    expect(within(bar).getByRole('link', { name: 'Diários' })).toHaveAttribute('aria-current', 'page');
    expect(within(bar).getByRole('button', { name: 'Mais' })).not.toHaveAttribute('aria-current');
    // The top bar names the area for the eye; the page's h1 names it for everyone.
    expect(screen.getByRole('banner')).toHaveTextContent('Diários');
  });

  it('shows the logo on the home page', async () => {
    emulatePhoneLayout();
    renderRoute('/');
    const bar = await screen.findByRole('navigation', { name: 'Principal' });

    expect(screen.getByText('OG LAB')).toBeInTheDocument();
    expect(within(bar).getByRole('link', { name: 'Início' })).toHaveAttribute('aria-current', 'page');
    expect(within(bar).getByText('Diários').closest('li')).toHaveTextContent('Diários');
  });

  it('shows an unbuilt tab and an unbuilt area of «Mais» as «Em breve», never as links', async () => {
    // Every area of the app is built now: a hand-made list with unbuilt ones shows how they read.
    const areas: readonly NavigationArea[] = [
      ...navigationAreas.map((area) => (area.label === 'Diários' ? { ...area, to: null } : area)),
      { label: 'Área nova', to: null, icon: 'academy' },
    ];
    emulatePhoneLayout();
    const user = userEvent.setup();
    renderRoute('/', { routeTable: [{ path: '/', element: <PhoneTabBar areas={areas} /> }] });
    const bar = await screen.findByRole('navigation', { name: 'Principal' });

    const tab = within(bar).getByText('Diários').closest('li');
    expect(tab).toHaveTextContent('DiáriosEm breve');
    expect(tab?.querySelector('a')).toBeNull();

    await user.click(within(bar).getByRole('button', { name: 'Mais' }));
    const sheet = screen.getByRole('dialog', { name: 'Mais' });
    const item = within(sheet).getByText('Área nova').closest('span');
    expect(item).toHaveTextContent('Área novaEm breve');
    expect(item?.closest('a')).toBeNull();
  });

  it('opens «Mais» with the other areas, «Perfil», «Gestão», «Dados» and «Sair», and closes it', async () => {
    emulatePhoneLayout();
    const user = userEvent.setup();
    renderRoute('/parceiros', { session: 'admin' });
    const bar = await screen.findByRole('navigation', { name: 'Principal' });
    const more = within(bar).getByRole('button', { name: 'Mais' });

    // Parceiros lives in «Mais», so «Mais» is the current tab.
    expect(more).toHaveAttribute('aria-current', 'page');
    await user.click(more);
    const sheet = screen.getByRole('dialog', { name: 'Mais' });
    expect(more).toHaveAttribute('aria-expanded', 'true');
    for (const name of ['Academia OG', 'Parceiros', 'Canais', 'Biblioteca', 'Gestão', 'Dados', 'Perfil']) {
      expect(within(sheet).getByRole('link', { name })).toBeInTheDocument();
    }
    expect(within(sheet).getByRole('link', { name: 'Parceiros' })).toHaveAttribute('aria-current', 'page');
    expect(within(sheet).getByRole('button', { name: 'Sair' })).toHaveAccessibleDescription(/Conectado como/);

    await user.click(within(sheet).getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('dialog', { name: 'Mais' })).not.toBeInTheDocument();
    expect(more).toHaveFocus();

    // Escape: the browser fires `cancel` on the modal, which jsdom does not.
    await user.click(more);
    fireEvent(screen.getByRole('dialog', { name: 'Mais' }), new Event('cancel', { cancelable: true }));
    expect(screen.queryByRole('dialog', { name: 'Mais' })).not.toBeInTheDocument();

    await user.click(more);
    await user.click(screen.getByRole('dialog', { name: 'Mais' }));
    expect(screen.queryByRole('dialog', { name: 'Mais' })).not.toBeInTheDocument();
  });

  it('closes «Mais» when a link in it changes the page, and keeps a member\'s sheet without the staff areas', async () => {
    emulatePhoneLayout();
    const user = userEvent.setup();
    const { router } = renderRoute('/diarios');
    const bar = await screen.findByRole('navigation', { name: 'Principal' });

    await user.click(within(bar).getByRole('button', { name: 'Mais' }));
    const sheet = screen.getByRole('dialog', { name: 'Mais' });
    expect(within(sheet).queryByRole('link', { name: 'Gestão' })).not.toBeInTheDocument();
    await user.click(within(sheet).getByRole('link', { name: 'Perfil' }));

    expect(router.state.location.pathname).toBe('/perfil');
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Mais' })).not.toBeInTheDocument();
    });
  });

  it('says so when «Sair» fails', async () => {
    emulatePhoneLayout();
    const user = userEvent.setup();
    renderRoute('/diarios', { authClient: { ...createFakeAuthClient('student'), signOut: () => Promise.resolve(false) } });
    const bar = await screen.findByRole('navigation', { name: 'Principal' });

    await user.click(within(bar).getByRole('button', { name: 'Mais' }));
    await user.click(await screen.findByRole('button', { name: 'Sair' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível sair agora.');
  });
});

describe('«Instalar o app» in «Mais»', () => {
  it('shows on a phone that can install the app and opens the steps', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query !== '(min-width: 48rem)' && query !== '(display-mode: standalone)' }));
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
    );
    const user = userEvent.setup();
    renderRoute('/diarios');
    const bar = await screen.findByRole('navigation', { name: 'Principal' });

    await user.click(within(bar).getByRole('button', { name: 'Mais' }));
    const sheet = screen.getByRole('dialog', { name: 'Mais' });
    await user.click(within(sheet).getByRole('button', { name: 'Instalar o app' }));

    expect(await screen.findByRole('dialog', { name: 'Instalar o OGLAB' })).toHaveTextContent('Adicionar à Tela de Início');
  });

  it('is not there in the installed app', async () => {
    emulatePhoneLayout();
    const user = userEvent.setup();
    renderRoute('/diarios');
    const bar = await screen.findByRole('navigation', { name: 'Principal' });

    await user.click(within(bar).getByRole('button', { name: 'Mais' }));

    expect(within(screen.getByRole('dialog', { name: 'Mais' })).queryByRole('button', { name: 'Instalar o app' })).not.toBeInTheDocument();
  });
});
