import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { buttonClasses } from './buttonClasses';
import { type MenuAction, MenuButton } from './MenuButton';

type ScrollIntoView = (options?: boolean | ScrollIntoViewOptions) => void;

/** Ana's actions; an inactive account offers «Reativar» where an active one offers «Desativar». */
function anaItems(onSelect: (label: string) => void, active = true): MenuAction[] {
  const item = (id: string, label: string, variant: MenuAction['variant'] = 'secondary'): MenuAction => ({
    id,
    label,
    variant,
    onSelect: () => {
      onSelect(label);
    },
  });
  return [
    item('rename', 'Editar nome'),
    item('roles', 'Editar cargos'),
    active ? item('status', 'Desativar', 'danger') : item('status', 'Reativar'),
    item('reset', 'Redefinir senha', 'danger'),
  ];
}

function page(items: readonly MenuAction[]) {
  return (
    <>
      <span id="ana-name">Ana Souza</span>
      <span id="ana-email">ana.souza@example.com</span>
      <button type="button">Antes</button>
      <MenuButton label="Gerenciar" targetIds="ana-name ana-email" items={items} />
      <button type="button">Depois</button>
      <p>Fora</p>
    </>
  );
}

function renderMenu(onSelect: (label: string) => void = vi.fn()) {
  const user = userEvent.setup();
  const { rerender } = render(page(anaItems(onSelect)));
  const button = screen.getByRole('button', { name: 'Gerenciar Ana Souza ana.souza@example.com' });

  return {
    user,
    button,
    rerender: (items: readonly MenuAction[]) => {
      rerender(page(items));
    },
  };
}

/** The sign after the label: hidden from the name, it only shows that the button opens a menu. */
const menuSign = (button: HTMLElement) => button.querySelector('[aria-hidden="true"]');

const itemNames = () => screen.getAllByRole('menuitem').map((item) => item.textContent);

describe('MenuButton', () => {
  it('is a collapsed button named by its label and whose actions they are, with no menu yet', () => {
    const { button } = renderMenu();

    expect(button).toHaveAttribute('aria-haspopup', 'menu');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).not.toHaveAttribute('aria-controls');
    expect(button.className).toContain(buttonClasses('secondary'));
    expect(button.className).toContain('w-full');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('shows ▾ after the label, outside the name, and ▴ while open', async () => {
    const { user, button } = renderMenu();

    expect(menuSign(button)).toHaveTextContent('▾');
    expect(button).toHaveTextContent(/^Gerenciar▾$/);

    await user.click(button);
    expect(menuSign(button)).toHaveTextContent('▴');
    expect(button).toHaveAccessibleName('Gerenciar Ana Souza ana.souza@example.com');

    await user.keyboard('{Escape}');
    expect(menuSign(button)).toHaveTextContent('▾');
  });

  it.each(['{Enter}', ' ', '{ArrowDown}'])('opens on the first item with %s', async (key) => {
    const { user, button } = renderMenu();

    button.focus();
    await user.keyboard(key);

    const menu = screen.getByRole('menu', { name: 'Gerenciar Ana Souza ana.souza@example.com' });
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(button).toHaveAttribute('aria-controls', menu.id);
    expect(itemNames()).toEqual(['Editar nome', 'Editar cargos', 'Desativar', 'Redefinir senha']);
    expect(screen.getByRole('menuitem', { name: 'Editar nome' })).toHaveFocus();
  });

  it('opens on the last item with ↑, and on the first with a click', async () => {
    const { user, button } = renderMenu();

    button.focus();
    await user.keyboard('{ArrowUp}');
    expect(screen.getByRole('menuitem', { name: 'Redefinir senha' })).toHaveFocus();

    await user.keyboard('{Escape}');
    await user.click(button);
    expect(screen.getByRole('menuitem', { name: 'Editar nome' })).toHaveFocus();
  });

  it('moves with the arrows, wrapping, and with Home and End; the items are no Tab stops', async () => {
    const { user, button } = renderMenu();

    await user.click(button);
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Desativar' })).toHaveFocus();
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Editar nome' })).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(screen.getByRole('menuitem', { name: 'Redefinir senha' })).toHaveFocus();
    await user.keyboard('{Home}');
    expect(screen.getByRole('menuitem', { name: 'Editar nome' })).toHaveFocus();
    await user.keyboard('{End}');
    expect(screen.getByRole('menuitem', { name: 'Redefinir senha' })).toHaveFocus();
    for (const item of screen.getAllByRole('menuitem')) {
      expect(item).toHaveAttribute('tabindex', '-1');
    }
  });

  it('closes on Escape, with focus back on the button', async () => {
    const { user, button } = renderMenu();

    await user.click(button);
    await user.keyboard('{ArrowDown}{Escape}');

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).toHaveFocus();
  });

  it('runs a chosen item once, closing the menu and sending focus to the button first', async () => {
    const focusedOnSelect: (Element | null)[] = [];
    const onSelect = vi.fn(() => {
      focusedOnSelect.push(document.activeElement);
    });
    const { user, button } = renderMenu(onSelect);

    button.focus();
    await user.keyboard('{ArrowDown}{ArrowUp}{Enter}');

    expect(onSelect).toHaveBeenCalledExactlyOnceWith('Redefinir senha');
    expect(focusedOnSelect).toEqual([button]);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(button).toHaveFocus();

    await user.click(button);
    await user.click(screen.getByRole('menuitem', { name: 'Editar cargos' }));
    expect(onSelect).toHaveBeenLastCalledWith('Editar cargos');
    expect(button).toHaveFocus();
  });

  it('closes on Tab, which goes on to the next control, and on Shift+Tab, which goes back', async () => {
    const { user, button } = renderMenu();

    await user.click(button);
    await user.tab();

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Depois' })).toHaveFocus();

    await user.click(button);
    await user.tab({ shift: true });

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Antes' })).toHaveFocus();
  });

  it('closes at once when focus leaves with no press under way, as a screen reader may move it', async () => {
    const { user, button } = renderMenu();

    await user.click(button);
    act(() => {
      screen.getByRole('button', { name: 'Depois' }).focus();
    });

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(button).toHaveAttribute('aria-expanded', 'false');
  });

  it('closes on a second click on the button, and on a click elsewhere only once the click lands', async () => {
    const { user, button } = renderMenu();

    await user.click(button);
    await user.click(button);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(button).toHaveFocus();

    await user.click(button);
    const after = screen.getByRole('button', { name: 'Depois' });
    await user.pointer({ keys: '[MouseLeft>]', target: after });
    // The press moved focus out, yet the menu stays until the release: the row keeps its height.
    expect(after).toHaveFocus();
    expect(screen.getByRole('menu')).toBeInTheDocument();
    await user.pointer({ keys: '[/MouseLeft]', target: after });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(after).toHaveFocus();

    await user.click(button);
    await user.click(screen.getByText('Fora'));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('keeps focus in the menu on a press on an item or on the open button', async () => {
    const { user, button } = renderMenu();

    await user.click(button);

    // Safari and Firefox on macOS do not focus a clicked button; a prevented press moves no focus
    // in any browser. user-event focuses as Chrome does, so only this assert covers their path.
    for (const item of screen.getAllByRole('menuitem')) {
      expect(fireEvent.mouseDown(item)).toBe(false);
    }
    expect(fireEvent.mouseDown(button)).toBe(false);
    expect(screen.getByRole('menuitem', { name: 'Editar nome' })).toHaveFocus();
  });

  it('runs an item whose press sent focus elsewhere, as Safari sends it to the table region', () => {
    const onSelect = vi.fn();
    const { button } = renderMenu(onSelect);

    fireEvent.click(button);
    const item = screen.getByRole('menuitem', { name: 'Editar cargos' });
    fireEvent.pointerDown(item);
    act(() => {
      screen.getByRole('button', { name: 'Antes' }).focus();
    });
    expect(screen.getByRole('menu')).toBeInTheDocument();
    fireEvent.click(item);

    expect(onSelect).toHaveBeenCalledExactlyOnceWith('Editar cargos');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it('brings the whole menu into view on opening, at once, after focusing its item', async () => {
    const focusedOnScroll: (Element | null)[] = [];
    const scroll = vi.fn<ScrollIntoView>(() => {
      focusedOnScroll.push(document.activeElement);
    });
    // jsdom has no scrollIntoView: a recorder stands in for this test only.
    Element.prototype.scrollIntoView = scroll;
    try {
      const { user, button } = renderMenu();

      button.focus();
      await user.keyboard('{ArrowUp}');

      expect(scroll).toHaveBeenCalledExactlyOnceWith({ block: 'nearest', behavior: 'instant' });
      expect(scroll.mock.contexts).toEqual([screen.getByRole('menu')]);
      expect(focusedOnScroll).toEqual([screen.getByRole('menuitem', { name: 'Redefinir senha' })]);
    } finally {
      Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
    }
  });

  it('keeps an item whose label follows a status, and its focus, when the status changes', async () => {
    const onSelect = vi.fn();
    const { user, button, rerender } = renderMenu(onSelect);

    await user.click(button);
    await user.keyboard('{ArrowDown}{ArrowDown}');
    const status = screen.getByRole('menuitem', { name: 'Desativar' });
    expect(status).toHaveFocus();

    // A refetch finds the account deactivated elsewhere.
    rerender(anaItems(onSelect, false));

    const reactivate = screen.getByRole('menuitem', { name: 'Reativar' });
    expect(reactivate).toBe(status);
    expect(reactivate).toHaveFocus();
    expect(reactivate.className).toContain(buttonClasses('secondary'));
    expect(itemNames()).toEqual(['Editar nome', 'Editar cargos', 'Reativar', 'Redefinir senha']);
  });

  it('draws each item as a kit button of its variant, secondary by default', async () => {
    const { user, button } = renderMenu();

    await user.click(button);

    expect(screen.getByRole('menuitem', { name: 'Editar nome' }).className).toContain(buttonClasses('secondary'));
    expect(screen.getByRole('menuitem', { name: 'Desativar' }).className).toContain(buttonClasses('danger'));
    expect(screen.getByRole('menuitem', { name: 'Redefinir senha' }).className).toContain(buttonClasses('danger'));
  });
});
