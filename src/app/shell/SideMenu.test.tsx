import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderRoute } from '../../test/renderRoute';
import { createFakeAuthClient } from '../../test/testAuthClient';
import { type NavigationArea, navigationAreas } from './navigation';
import { SideMenu } from './SideMenu';

/** A session whose «Sair» the server never confirms. */
function failingSignOut() {
  return { ...createFakeAuthClient('student'), signOut: () => Promise.resolve(false) };
}

function renderMenu() {
  const rendered = renderRoute('/academia');
  const menu = screen.getByRole('navigation', { name: 'Principal' });
  return { ...rendered, menu, user: userEvent.setup() };
}

/** An area the menu lists but that is not built: every area of the app is built now, so only this list has one. */
const unbuilt = 'Área nova';

/** The menu alone with an unbuilt area, «Em breve», among the app's areas, under a page heading. */
function renderMenuWithUnbuiltArea() {
  const areas: readonly NavigationArea[] = [...navigationAreas, { label: unbuilt, to: null, icon: 'academy' }];
  render(
    <MemoryRouter initialEntries={['/']}>
      <h1>Página</h1>
      <SideMenu areas={areas} />
    </MemoryRouter>,
  );
  const menu = screen.getByRole('navigation', { name: 'Principal' });
  return { menu, user: userEvent.setup() };
}

/** The menu of a session restored at boot, whose «Sair» fails. */
async function renderMenuWithFailingSignOut() {
  renderRoute('/academia', { authClient: failingSignOut() });
  const menu = await screen.findByRole('navigation', { name: 'Principal' });
  return { menu, user: userEvent.setup() };
}

const expandedWidth = 'md:w-[calc(14.75rem+var(--menu-scrollbar,0px))]';
const collapsedWidth = 'md:w-[calc(4.125rem+var(--menu-scrollbar,0px))]';

function expectOpen(menu: HTMLElement, open: boolean) {
  if (open) {
    expect(menu).toHaveAttribute('data-expanded');
    expect(menu).toHaveClass(expandedWidth);
  } else {
    expect(menu).not.toHaveAttribute('data-expanded');
    expect(menu).toHaveClass(collapsedWidth);
  }
}

/** Gives the menu's scroll fixed metrics, as jsdom lays nothing out. */
function setScrollMetrics(scroller: HTMLElement, metrics: Partial<Record<'scrollLeft' | 'scrollWidth' | 'clientWidth' | 'offsetWidth', number>>) {
  for (const [key, value] of Object.entries(metrics)) {
    Object.defineProperty(scroller, key, { configurable: true, value });
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
});

/** A tap with a finger: a touch press and release, which the browser follows with a click. */
async function tap(user: ReturnType<typeof userEvent.setup>, target: Element) {
  await user.pointer({ keys: '[TouchA]', target });
}

describe('SideMenu', () => {
  it('keeps its old phone classes and, from md, is a pill in the content row of the shell grid, collapsed at first', () => {
    const { menu } = renderMenu();

    expect(menu).toHaveClass('glass-menu', 'fixed', 'inset-x-3', 'bottom-[calc(1rem+env(safe-area-inset-bottom))]');
    // As tall as the content's row: its top and bottom are the first and last cards' (2026-12-11).
    expect(menu).toHaveClass('md:relative', 'md:col-start-1', 'md:row-start-2', 'md:self-stretch', 'md:ml-5', 'md:flex-col');
    expectOpen(menu, false);
  });

  it('opens on a mouse hover and closes when the mouse leaves', async () => {
    const { menu, user } = renderMenu();

    await user.hover(menu);
    expectOpen(menu, true);

    await user.unhover(menu);
    expectOpen(menu, false);
  });

  it('stays open while hovered when focus leaves it, as after a click on a link', async () => {
    const { menu, user } = renderMenu();

    await user.hover(menu);
    within(menu).getByRole('link', { name: 'Academia OG' }).focus();
    act(() => {
      screen.getByRole('heading', { level: 1 }).focus();
    });
    expectOpen(menu, true);
  });

  it('opens when keyboard focus enters it and closes when focus leaves it', async () => {
    const { menu, user } = renderMenu();
    screen.getByRole('heading', { level: 1 }).blur();

    await user.tab();
    expectOpen(menu, false);
    await user.tab();
    expect(within(menu).getByRole('link', { name: 'Início' })).toHaveFocus();
    expectOpen(menu, true);

    await user.tab();
    expect(within(menu).getByRole('link', { name: 'Academia OG' })).toHaveFocus();
    expectOpen(menu, true);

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
    expectOpen(menu, true);

    await user.tab();
    expect(menu).not.toContainElement(document.activeElement instanceof HTMLElement ? document.activeElement : null);
    expectOpen(menu, false);
  });

  it('closes on Escape with focus kept where it was, and opens again when focus moves on', async () => {
    const { menu, user } = renderMenu();
    const home = within(menu).getByRole('link', { name: 'Início' });
    screen.getByRole('heading', { level: 1 }).blur();
    await user.tab();
    await user.tab();
    expectOpen(menu, true);

    await user.keyboard('{Escape}');
    expectOpen(menu, false);
    expect(home).toHaveFocus();

    await user.tab();
    expectOpen(menu, true);
  });

  it('closes on Escape while hovered, too', async () => {
    const { menu, user } = renderMenu();

    await user.hover(menu);
    await user.keyboard('{Escape}');
    expectOpen(menu, false);
  });

  it('toggles on a tap on touch, and closes on a tap outside it', async () => {
    const { menu, user } = renderMenuWithUnbuiltArea();
    const item = within(menu).getByText(unbuilt);

    await tap(user, item);
    expectOpen(menu, true);
    await tap(user, item);
    expectOpen(menu, false);

    await tap(user, menu);
    expectOpen(menu, true);
    await tap(user, screen.getByRole('heading', { level: 1 }));
    expectOpen(menu, false);
  });

  it('does not open when a tap focuses a control, and closes when a tapped link leads away', async () => {
    const { menu, user } = renderMenuWithUnbuiltArea();
    const academia = within(menu).getByRole('link', { name: 'Discussões' });

    // Some browsers focus a tapped link: that focus must not open the menu.
    await user.pointer({ keys: '[TouchA>]', target: academia });
    act(() => {
      academia.focus();
    });
    expectOpen(menu, false);
    await user.pointer({ keys: '[/TouchA]', target: academia });
    expectOpen(menu, false);

    await tap(user, within(menu).getByText(unbuilt));
    expectOpen(menu, true);
    await tap(user, academia);
    expectOpen(menu, false);
  });

  it('keeps its state when a tap presses «Sair»', async () => {
    const { menu, user } = await renderMenuWithFailingSignOut();

    await tap(user, menu);
    expectOpen(menu, true);
    await tap(user, within(menu).getByRole('button', { name: 'Sair' }));
    expectOpen(menu, true);
  });

  it('shows the failure of «Sair» inside the menu, drawn only while it is expanded', async () => {
    const { menu, user } = await renderMenuWithFailingSignOut();

    await user.hover(menu);
    await user.click(within(menu).getByRole('button', { name: 'Sair' }));

    const alert = await within(menu).findByRole('alert');
    expect(alert).toHaveTextContent('Não foi possível sair agora. Verifique a conexão e tente de novo.');
    // Outside the scrolling list, so neither the scroll nor the bar's edge clips it.
    expect(alert.closest('.menu-scroller')).toBeNull();
    expect(alert).toHaveClass('md:sr-only', 'md:group-data-expanded:not-sr-only');
    await waitFor(() => {
      expect(within(menu).getByRole('button', { name: 'Sair' })).toHaveFocus();
    });
  });

  it('shows every name on phones and keeps «Em breve» in each unbuilt item for screen readers', () => {
    const { menu } = renderMenuWithUnbuiltArea();
    const name = within(menu).getByText(unbuilt);
    const note = name.parentElement?.querySelector('span:last-child');

    expect(name.closest('.max-md\\:not-sr-only')).not.toBeNull();
    expect(note).toHaveTextContent('Em breve');
    expect(note).toHaveClass('sr-only', 'md:not-sr-only');
    expect(name.closest('li')).toHaveTextContent(`${unbuilt}Em breve`);
  });

  it('fades the edges beyond which items lie, as the scroll moves', () => {
    const { menu } = renderMenu();
    const scroller = menu.querySelector('.menu-scroller');
    if (!(scroller instanceof HTMLElement)) {
      throw new Error('The menu has no scroll');
    }
    expect(menu).not.toHaveAttribute('data-more-start');
    expect(menu).not.toHaveAttribute('data-more-end');

    setScrollMetrics(scroller, { scrollLeft: 0, scrollWidth: 900, clientWidth: 366, offsetWidth: 366 });
    fireEvent.scroll(scroller);
    expect(menu).not.toHaveAttribute('data-more-start');
    expect(menu).toHaveAttribute('data-more-end');

    setScrollMetrics(scroller, { scrollLeft: 534 });
    fireEvent.scroll(scroller);
    expect(menu).toHaveAttribute('data-more-start');
    expect(menu).not.toHaveAttribute('data-more-end');
  });

  it('widens the pill by its scrollbar, so its items keep their 44 px', () => {
    const { menu } = renderMenu();
    const scroller = menu.querySelector('.menu-scroller');
    if (!(scroller instanceof HTMLElement)) {
      throw new Error('The menu has no scroll');
    }

    setScrollMetrics(scroller, { offsetWidth: 44, clientWidth: 36 });
    fireEvent(window, new Event('resize'));
    expect(menu.style.getPropertyValue('--menu-scrollbar')).toBe('8px');
  });

  it('brings the current item just into the pill\'s view, vertically', () => {
    const rects = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const item = this.getAttribute('aria-current') === 'page';
      return DOMRect.fromRect(item ? { x: 10, y: 500, width: 44, height: 44 } : { x: 0, y: 0, width: 66, height: 400 });
    });
    try {
      const { menu } = renderMenu();
      const scroller = menu.querySelector('.menu-scroller');

      expect(scroller?.scrollTop).toBe(144);
      expect(scroller?.scrollLeft).toBe(0);
    } finally {
      rects.mockRestore();
    }
  });
});
