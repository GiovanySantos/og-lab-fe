import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MoreMenu } from './MoreMenu';

function renderMenu(run = vi.fn()) {
  render(
    <MoreMenu
      label="Moderar @zion"
      title="@zion"
      items={[
        { id: 'mute', label: 'Deixar @zion mudo', run },
        { id: 'remove', label: 'Tirar @zion da sala', danger: true, run },
      ]}
      note="Quem fica mudo pode ligar o microfone de novo."
    />,
  );
  return screen.getByRole('button', { name: 'Moderar @zion' });
}

/** The button's place in a 1000 × 800 window. */
function placeButton(button: HTMLElement, rect: { readonly left: number; readonly top: number }) {
  vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(new DOMRect(rect.left, rect.top, 36, 36));
  vi.stubGlobal('innerWidth', 1000);
  vi.stubGlobal('innerHeight', 800);
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('MoreMenu', () => {
  it('opens under the button, on its right edge, and moves through its items with the arrows', async () => {
    const user = userEvent.setup();
    const button = renderMenu();

    placeButton(button, { left: 600, top: 100 });
    await user.click(button);

    const menu = screen.getByRole('menu', { name: '@zion' });
    expect(menu).toHaveStyle({ top: '144px', right: '364px' });
    expect(menu).toHaveAccessibleDescription('Quem fica mudo pode ligar o microfone de novo.');
    expect(screen.getByRole('menuitem', { name: 'Deixar @zion mudo' })).toHaveFocus();

    await user.keyboard('{ArrowUp}');
    expect(screen.getByRole('menuitem', { name: 'Tirar @zion da sala' })).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Deixar @zion mudo' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it('opens over a button low in the window, on its left edge when there is no room', async () => {
    const user = userEvent.setup();
    const button = renderMenu();

    placeButton(button, { left: 20, top: 700 });
    await user.click(button);
    expect(screen.getByRole('menu')).toHaveStyle({ bottom: '108px', left: '20px' });
  });

  it('runs an item, and closes on Tab, a click outside or a scroll', async () => {
    const run = vi.fn();
    const user = userEvent.setup();
    const button = renderMenu(run);

    await user.click(button);
    await user.click(screen.getByRole('menuitem', { name: 'Tirar @zion da sala' }));
    expect(run).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    await user.click(button);
    await user.keyboard('{Tab}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    await user.click(button);
    await user.click(document.body);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    await user.click(button);
    fireEvent.scroll(screen.getByRole('menu'));
    expect(screen.getByRole('menu')).toBeInTheDocument();
    fireEvent.scroll(window);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});
