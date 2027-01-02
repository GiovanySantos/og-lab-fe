import { act, createEvent, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Button } from './Button';
import { buttonClasses } from './buttonClasses';
import { ConfirmDialog, type ConfirmTone } from './ConfirmDialog';
import { Dialog } from './Dialog';
import { FormDialog } from './FormDialog';
import { TextField } from './TextField';

function ConfirmHarness({
  pending = false,
  onConfirm = vi.fn(),
  error,
  tone = 'primary',
}: {
  pending?: boolean;
  onConfirm?: () => void;
  error?: string;
  tone?: ConfirmTone;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button onClick={() => { setOpen(true); }}>Desativar</Button>
      {open && (
        <ConfirmDialog
          title="Desativar a conta de Ana Souza?"
          message="A pessoa sai de todas as sessões."
          confirmLabel="Desativar"
          tone={tone}
          pendingLabel="Desativando…"
          pending={pending}
          error={error}
          onConfirm={onConfirm}
          onCancel={() => { setOpen(false); }}
        />
      )}
    </>
  );
}

function FormHarness({ onSubmit, pending = false }: { onSubmit: (form: FormData) => void; pending?: boolean }) {
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <Button onClick={() => { setOpen(true); }}>Editar nome</Button>
      {open && (
        <FormDialog
          title="Editar nome de Ana Souza"
          submitLabel="Salvar"
          pendingLabel="Salvando…"
          pending={pending}
          onSubmit={onSubmit}
          onCancel={() => { setOpen(false); }}
          initialFocusRef={inputRef}
        >
          <TextField need="required" ref={inputRef} label="Nome" name="displayName" defaultValue="Ana Souza" />
        </FormDialog>
      )}
    </>
  );
}

describe('ConfirmDialog', () => {
  it('opens as a modal named by its question, described by its message, with focus on «Cancelar»', async () => {
    const user = userEvent.setup();
    render(<ConfirmHarness />);

    await user.click(screen.getByRole('button', { name: 'Desativar' }));

    const dialog = screen.getByRole('dialog', { name: 'Desativar a conta de Ana Souza?' });
    expect(dialog).toHaveAttribute('open');
    expect(dialog).toHaveAccessibleDescription('A pessoa sai de todas as sessões.');
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus();
  });

  it('draws the confirm button primary by default and danger with `tone="danger"`, focus still on «Cancelar»', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<ConfirmHarness />);

    await user.click(screen.getByRole('button', { name: 'Desativar' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('button', { name: 'Desativar' }).className).toContain(buttonClasses('primary'));
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    rerender(<ConfirmHarness tone="danger" />);
    await user.click(screen.getByRole('button', { name: 'Desativar' }));
    const danger = screen.getByRole('dialog');
    expect(within(danger).getByRole('button', { name: 'Desativar' }).className).toContain(buttonClasses('danger'));
    // «Cancelar» stays the safe default; «Desativar» keeps its place, first.
    expect(within(danger).getByRole('button', { name: 'Cancelar' })).toHaveFocus();
    expect(within(danger).getAllByRole('button').map((button) => button.textContent)).toEqual(['Desativar', 'Cancelar']);
  });

  it('closes on «Cancelar» and on Escape, returning focus to the control that opened it', async () => {
    const user = userEvent.setup();
    render(<ConfirmHarness />);
    const invoker = screen.getByRole('button', { name: 'Desativar' });

    await user.click(invoker);
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(invoker).toHaveFocus();

    await user.click(invoker);
    // The browser fires `cancel` on Escape; jsdom does not, so the test does.
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(invoker).toHaveFocus();
  });

  it('keeps the confirm button in place reading the pending label, and ignores Escape and «Cancelar» meanwhile', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(<ConfirmHarness pending onConfirm={onConfirm} />);

    await user.click(screen.getByRole('button', { name: 'Desativar' }));
    const dialog = screen.getByRole('dialog');
    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    await user.click(screen.getByRole('button', { name: 'Desativando…' }));

    expect(dialog).toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('stops Escape before it becomes `cancel` while busy, and only then', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<ConfirmHarness pending />);
    await user.click(screen.getByRole('button', { name: 'Desativar' }));
    const dialog = screen.getByRole('dialog');

    const busyEscape = createEvent.keyDown(dialog, { key: 'Escape' });
    fireEvent(dialog, busyEscape);
    expect(busyEscape.defaultPrevented).toBe(true);

    rerender(<ConfirmHarness />);
    const idleEscape = createEvent.keyDown(dialog, { key: 'Escape' });
    fireEvent(dialog, idleEscape);
    expect(idleEscape.defaultPrevented).toBe(false);
  });

  it('opens again when the browser closes it while busy, and closes like Escape otherwise', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<ConfirmHarness pending />);
    const invoker = screen.getByRole('button', { name: 'Desativar' });
    await user.click(invoker);
    const dialog = screen.getByRole('dialog');
    if (!(dialog instanceof HTMLDialogElement)) {
      throw new Error('not a dialog');
    }

    // Chromium closes a modal by itself, with no `cancel`, on a second Escape.
    act(() => {
      dialog.close();
    });
    expect(dialog).toHaveAttribute('open');
    expect(dialog).toBeInTheDocument();

    rerender(<ConfirmHarness />);
    act(() => {
      dialog.close();
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(invoker).toHaveFocus();
  });

  it('shows a refusal in its alert region, which exists from the start', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<ConfirmHarness />);
    await user.click(screen.getByRole('button', { name: 'Desativar' }));
    const region = screen.getByRole('alert');

    expect(region).toBeEmptyDOMElement();
    rerender(<ConfirmHarness error="Você não pode desativar a sua própria conta." />);
    expect(region).toHaveTextContent('Você não pode desativar a sua própria conta.');
  });
});

describe('FormDialog', () => {
  it('starts on its first field and hands the form data over on submit', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<FormHarness onSubmit={onSubmit} />);

    await user.click(screen.getByRole('button', { name: 'Editar nome' }));
    const field = screen.getByRole('textbox', { name: 'Nome' });
    expect(field).toHaveFocus();

    await user.clear(field);
    await user.type(field, 'Ana Lima{Enter}');

    expect(onSubmit).toHaveBeenCalledOnce();
    expect(onSubmit.mock.calls[0]?.[0]).toBeInstanceOf(FormData);
    expect(screen.getByRole('dialog', { name: 'Editar nome de Ana Souza' })).toBeInTheDocument();
  });

  it('says the pending label in a status region when sent from a field, not from its button', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const { rerender } = render(<FormHarness onSubmit={onSubmit} />);
    await user.click(screen.getByRole('button', { name: 'Editar nome' }));
    const status = screen.getByRole('status');
    expect(status).toBeEmptyDOMElement();

    await user.type(screen.getByRole('textbox', { name: 'Nome' }), '{Enter}');
    rerender(<FormHarness onSubmit={onSubmit} pending />);
    expect(status).toHaveTextContent('Salvando…');

    rerender(<FormHarness onSubmit={onSubmit} />);
    expect(status).toBeEmptyDOMElement();
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    rerender(<FormHarness onSubmit={onSubmit} pending />);
    expect(status).toBeEmptyDOMElement();
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });
});

// design-system.md, «Layout stability»: a dialog taller than the window scrolls its body only.
describe('Dialog layout', () => {
  it('pins the title and the footer around a body that scrolls, inside one form when it has onSubmit', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: { preventDefault: () => void }) => {
      event.preventDefault();
    });
    render(
      <Dialog title="Novo aviso" onSubmit={onSubmit} footer={<Button type="submit">Publicar</Button>}>
        <TextField need="required" label="Título" name="title" />
      </Dialog>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Novo aviso' });
    const body = dialog.querySelector('[data-dialog-body]');
    const footer = dialog.querySelector('[data-dialog-footer]');

    expect(dialog).toHaveClass('open:flex', 'flex-col', 'overflow-hidden', 'max-h-[calc(100dvh-2rem)]');
    expect(body).toHaveClass('min-h-0', 'flex-1', 'overflow-y-auto');
    expect(body).toContainElement(screen.getByLabelText('Título'));
    expect(footer).toHaveClass('flex-none');
    expect(body).not.toContainElement(screen.getByRole('button', { name: 'Publicar' }));
    expect(screen.getByRole('button', { name: 'Publicar' }).closest('form')).toBe(screen.getByLabelText('Título').closest('form'));

    await user.type(screen.getByLabelText('Título'), 'Aviso{Enter}');
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('has no footer or form when it is not given one', () => {
    render(
      <Dialog title="Aviso">
        <p>Texto.</p>
      </Dialog>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Aviso' });

    expect(dialog.querySelector('[data-dialog-footer]')).toBeNull();
    expect(dialog.querySelector('form')).toBeNull();
  });
});

