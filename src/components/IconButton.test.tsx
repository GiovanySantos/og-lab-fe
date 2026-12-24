import { createRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { IconButton } from './IconButton';

function tooltipOf(button: HTMLElement): HTMLElement {
  const tip = button.querySelector<HTMLElement>('[data-tooltip]');
  if (tip === null) {
    throw new Error('no tooltip');
  }
  return tip;
}

describe('IconButton', () => {
  beforeEach(() => {
    // jsdom lays nothing out: the window is given a width.
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1024);
  });

  it('names itself with its label and keeps the tooltip, a manual popover, from assistive technology', () => {
    render(<IconButton label="Anexar foto" icon={<svg />} />);

    const button = screen.getByRole('button', { name: 'Anexar foto' });
    const tip = tooltipOf(button);

    expect(button).toHaveAttribute('type', 'button');
    expect(tip).toHaveAttribute('popover', 'manual');
    expect(tip).toHaveAttribute('aria-hidden', 'true');
    expect(tip).toHaveTextContent('Anexar foto');
    expect(tip).not.toHaveAttribute('data-popover-open');
  });

  it('shows the tooltip in the top layer while a mouse is over it, placed against the window', () => {
    render(<IconButton label="Denunciar" tooltip="above" icon={<svg />} />);
    const button = screen.getByRole('button', { name: 'Denunciar' });
    const tip = tooltipOf(button);
    vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(new DOMRect(200, 300, 36, 36));
    vi.spyOn(tip, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 90, 28));

    fireEvent.pointerEnter(button, { pointerType: 'mouse' });

    expect(tip).toHaveAttribute('data-popover-open');
    expect(tip.style.top).toBe('264px');
    expect(tip.style.left).toBe('146px');

    fireEvent.pointerLeave(button, { pointerType: 'mouse' });

    expect(tip).not.toHaveAttribute('data-popover-open');
  });

  it('follows the button when something scrolls or the window resizes', () => {
    render(<IconButton label="Editar" icon={<svg />} />);
    const button = screen.getByRole('button', { name: 'Editar' });
    const tip = tooltipOf(button);
    const rect = vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(new DOMRect(200, 300, 36, 36));
    vi.spyOn(tip, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 60, 28));
    fireEvent.pointerEnter(button, { pointerType: 'mouse' });

    expect(tip.style.top).toBe('344px');

    rect.mockReturnValue(new DOMRect(200, 100, 36, 36));
    fireEvent.scroll(document.body);

    expect(tip.style.top).toBe('144px');

    rect.mockReturnValue(new DOMRect(300, 100, 36, 36));
    fireEvent(window, new Event('resize'));

    expect(tip.style.left).toBe('276px');
  });

  it('shows no tooltip for a touch, which has no hover', () => {
    render(<IconButton label="Apagar" icon={<svg />} />);
    const button = screen.getByRole('button', { name: 'Apagar' });

    fireEvent.pointerEnter(button, { pointerType: 'touch' });

    expect(tooltipOf(button)).not.toHaveAttribute('data-popover-open');
  });

  it('shows the tooltip on keyboard focus, not on a click’s focus, and hides it on blur', async () => {
    const user = userEvent.setup();
    render(
      <>
        <IconButton label="Fixar no início" icon={<svg />} />
        <button type="button">Depois</button>
      </>,
    );
    const button = screen.getByRole('button', { name: 'Fixar no início' });
    const tip = tooltipOf(button);

    await user.tab();

    expect(button).toHaveFocus();
    expect(tip).toHaveAttribute('data-popover-open');

    await user.tab();

    expect(tip).not.toHaveAttribute('data-popover-open');

    // A programmatic focus, as a click's, does not match :focus-visible.
    vi.spyOn(button, 'matches').mockReturnValue(false);
    fireEvent.focus(button);

    expect(tip).not.toHaveAttribute('data-popover-open');
  });

  it('closes the tooltip on Escape without letting the key reach a dialog around it, until the pointer comes back', () => {
    const onDialogKey = vi.fn();
    render(
      <div onKeyDown={onDialogKey}>
        <IconButton label="Remover foto" icon={<svg />} />
      </div>,
    );
    const button = screen.getByRole('button', { name: 'Remover foto' });
    const tip = tooltipOf(button);

    fireEvent.pointerEnter(button, { pointerType: 'mouse' });
    fireEvent.keyDown(button, { key: 'Escape' });

    expect(tip).not.toHaveAttribute('data-popover-open');
    expect(onDialogKey).not.toHaveBeenCalled();

    // Closed, Escape goes on to whatever handles it.
    fireEvent.keyDown(button, { key: 'Escape' });
    expect(onDialogKey).toHaveBeenCalledOnce();

    fireEvent.pointerLeave(button, { pointerType: 'mouse' });
    fireEvent.pointerEnter(button, { pointerType: 'mouse' });

    expect(tip).toHaveAttribute('data-popover-open');
  });

  it('passes the handlers it was given on, after its own', () => {
    const handlers = {
      onPointerEnter: vi.fn(),
      onPointerLeave: vi.fn(),
      onFocus: vi.fn(),
      onBlur: vi.fn(),
      onKeyDown: vi.fn(),
    };
    render(<IconButton label="Copiar" icon={<svg />} {...handlers} />);
    const button = screen.getByRole('button', { name: 'Copiar' });

    fireEvent.pointerEnter(button, { pointerType: 'mouse' });
    fireEvent.pointerLeave(button, { pointerType: 'mouse' });
    fireEvent.focus(button);
    fireEvent.blur(button);
    fireEvent.keyDown(button, { key: 'Enter' });

    for (const handler of Object.values(handlers)) {
      expect(handler).toHaveBeenCalledOnce();
    }
  });

  it('hands the button to an object ref and to a function ref', () => {
    const objectRef = createRef<HTMLButtonElement>();
    const { unmount } = render(<IconButton ref={objectRef} label="Um" icon={<svg />} />);

    expect(objectRef.current).toBe(screen.getByRole('button', { name: 'Um' }));
    unmount();

    const functionRef = vi.fn();
    render(<IconButton ref={functionRef} label="Dois" icon={<svg />} />);

    expect(functionRef).toHaveBeenCalledWith(screen.getByRole('button', { name: 'Dois' }));
  });

  it('draws a pressed toggle in og-gold with aria-pressed, and the md size by default', () => {
    render(
      <>
        <IconButton label="Fixar" pressed icon={<svg />} />
        <IconButton label="Pequeno" size="sm" icon={<svg />} />
      </>,
    );

    const pressed = screen.getByRole('button', { name: 'Fixar' });
    expect(pressed).toHaveAttribute('aria-pressed', 'true');
    expect(pressed.className).toContain('bg-og-gold');
    expect(pressed.className).toContain('size-11');
    expect(screen.getByRole('button', { name: 'Pequeno' }).className).toContain('size-9');
  });
});
