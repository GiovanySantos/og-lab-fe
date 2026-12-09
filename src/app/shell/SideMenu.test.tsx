import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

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

function expectOpen(menu: HTMLElement, open: boolean) {
  if (open) {
    expect(menu).toHaveAttribute('data-expanded');
    expect(menu).toHaveClass('w-59');
  } else {
    expect(menu).not.toHaveAttribute('data-expanded');
    expect(menu).toHaveClass('w-16.5');
  }
}

/** A tap with a finger: a touch press and release, which the browser follows with a click. */
async function tap(user: ReturnType<typeof userEvent.setup>, target: Element) {
  await user.pointer({ keys: '[TouchA]', target });
}

describe('SideMenu', () => {
  it('floats fixed at the left edge, vertically centred, collapsed at first', () => {
    const { menu } = renderMenu();

    expect(menu).toHaveClass('glass-menu', 'fixed', 'top-1/2', '-translate-y-1/2', 'left-3', 'sm:left-5');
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
    expect(within(menu).getByRole('link', { name: 'Academia OG' })).toHaveFocus();
    expectOpen(menu, true);

    await user.tab();
    expect(within(menu).getByRole('button', { name: 'Sair' })).toHaveFocus();
    expectOpen(menu, true);

    await user.tab();
    expect(menu).not.toContainElement(document.activeElement instanceof HTMLElement ? document.activeElement : null);
    expectOpen(menu, false);
  });

  it('closes on Escape with focus kept where it was, and opens again when focus moves on', async () => {
    const { menu, user } = renderMenu();
    const academia = within(menu).getByRole('link', { name: 'Academia OG' });
    screen.getByRole('heading', { level: 1 }).blur();
    await user.tab();
    await user.tab();
    expectOpen(menu, true);

    await user.keyboard('{Escape}');
    expectOpen(menu, false);
    expect(academia).toHaveFocus();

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
    const discussions = within(menu).getByText('Discussões');

    await tap(user, discussions);
    expectOpen(menu, true);
    await tap(user, discussions);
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

    await tap(user, within(menu).getByText('Diários'));
    expectOpen(menu, true);
    await tap(user, academia);
    expectOpen(menu, false);
  });

  it('keeps its state when a tap presses «Sair»', async () => {
    const { menu, user } = await renderMenuWithFailingSignOut();

    await tap(user, within(menu).getByText('Canais'));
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
    expect(alert).toHaveClass('sr-only', 'group-data-expanded:not-sr-only');
    await waitFor(() => {
      expect(within(menu).getByRole('button', { name: 'Sair' })).toHaveFocus();
    });
  });
});
