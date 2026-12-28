import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderAcademiaRoute } from '../../test/renderRoute';
import { createFakeAuthClient } from '../../test/testAuthClient';

/** A session whose «Sair» the server never confirms. */
function failingSignOut() {
  return { ...createFakeAuthClient('student'), signOut: () => Promise.resolve(false) };
}

function renderMenu() {
  const rendered = renderAcademiaRoute('/academia');
  const menu = screen.getByRole('navigation', { name: 'Principal' });
  return { ...rendered, menu, user: userEvent.setup() };
}

/** The menu of a session restored at boot, whose «Sair» fails. */
async function renderMenuWithFailingSignOut() {
  renderAcademiaRoute('/academia', { authClient: failingSignOut() });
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

/** The phone's layout: `matchMedia` says the pill's query does not match. */
function emulatePhoneLayout() {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query !== '(min-width: 48rem)' }));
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
  it('is a bar at the bottom on phones and, from md, a pill in the content row of the shell grid, collapsed at first', () => {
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
    const { menu, user } = renderMenu();
    const channels = within(menu).getByText('Biblioteca');

    await tap(user, channels);
    expectOpen(menu, true);
    await tap(user, channels);
    expectOpen(menu, false);

    await tap(user, menu);
    expectOpen(menu, true);
    await tap(user, screen.getByRole('heading', { level: 1 }));
    expectOpen(menu, false);
  });

  it('does not open when a tap focuses a control, and closes when a tapped link leads away', async () => {
    const { menu, user } = renderMenu();
    const academia = within(menu).getByRole('link', { name: 'Academia OG' });

    // Some browsers focus a tapped link: that focus must not open the menu.
    await user.pointer({ keys: '[TouchA>]', target: academia });
    act(() => {
      academia.focus();
    });
    expectOpen(menu, false);
    await user.pointer({ keys: '[/TouchA]', target: academia });
    expectOpen(menu, false);

    await tap(user, within(menu).getByText('Biblioteca'));
    expectOpen(menu, true);
    await tap(user, academia);
    expectOpen(menu, false);
  });

  it('keeps its state when a tap presses «Sair»', async () => {
    const { menu, user } = await renderMenuWithFailingSignOut();

    await tap(user, within(menu).getByText('Biblioteca'));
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

  it('never expands on phones: neither a hover, nor focus, nor a tap', async () => {
    emulatePhoneLayout();
    const { menu, user } = renderMenu();

    await user.hover(menu);
    expectOpen(menu, false);
    await user.unhover(menu);

    screen.getByRole('heading', { level: 1 }).blur();
    await user.tab();
    await user.tab();
    expect(within(menu).getByRole('link', { name: 'Início' })).toHaveFocus();
    expectOpen(menu, false);

    await tap(user, within(menu).getByText('Biblioteca'));
    expectOpen(menu, false);
  });

  it('shows every name on phones and keeps «Em breve» in each unbuilt item for screen readers', () => {
    const { menu } = renderMenu();
    const biblioteca = within(menu).getByText('Biblioteca');
    const note = biblioteca.parentElement?.querySelector('span:last-child');

    expect(biblioteca.closest('.max-md\\:not-sr-only')).not.toBeNull();
    expect(note).toHaveTextContent('Em breve');
    expect(note).toHaveClass('sr-only', 'md:not-sr-only');
    expect(biblioteca.closest('li')).toHaveTextContent('BibliotecaEm breve');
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

  it('centres the current item on the phone\'s bar by scrolling its own list, never the page', () => {
    emulatePhoneLayout();
    // jsdom lays nothing out: the list is 300 px wide and the current item sits past its right edge.
    const rects = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const item = this.getAttribute('aria-current') === 'page';
      return DOMRect.fromRect(item ? { x: 340, y: 10, width: 62, height: 56 } : { x: 0, y: 0, width: 300, height: 70 });
    });
    try {
      const { menu } = renderMenu();
      const scroller = menu.querySelector('.menu-scroller');

      // The item's centre (371) moves to the list's (150).
      expect(scroller?.scrollLeft).toBe(221);
      expect(scroller?.scrollTop).toBe(0);
    } finally {
      rects.mockRestore();
    }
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
