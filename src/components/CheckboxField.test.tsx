import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { CheckboxField } from './CheckboxField';
import { TextField } from './TextField';

describe('CheckboxField', () => {
  it('is a native checkbox named by its label, described by its hint, toggled by a click on the label', async () => {
    const user = userEvent.setup();
    render(<CheckboxField label="Manter conectado" name="remember" hint="Por até 7 dias neste navegador." />);

    const box = screen.getByRole('checkbox', { name: 'Manter conectado' });

    expect(box).toHaveAttribute('type', 'checkbox');
    expect(box).toHaveAttribute('name', 'remember');
    expect(box).toHaveAccessibleDescription('Por até 7 dias neste navegador.');
    expect(box).not.toBeChecked();

    await user.click(screen.getByText('Manter conectado'));
    expect(box).toBeChecked();

    await user.keyboard(' ');
    expect(box).not.toBeChecked();
  });

  it('wraps the box and its text in one label, so the whole row is the target', async () => {
    const user = userEvent.setup();
    render(<CheckboxField label="Turma 2026" />);
    const box = screen.getByRole('checkbox', { name: 'Turma 2026' });
    const row = box.closest('label');

    expect(row).toHaveTextContent('Turma 2026');
    expect(row).toHaveClass('min-h-11');
    if (row !== null) {
      await user.click(row);
    }
    expect(box).toBeChecked();
  });

  it('has no description without a hint', () => {
    render(<CheckboxField label="Turma 2026" />);

    expect(screen.getByRole('checkbox', { name: 'Turma 2026' })).not.toHaveAccessibleDescription();
  });
});

describe('TextField hint', () => {
  it('describes the input by its hint, then by its error', () => {
    render(<TextField need="required" label="Nova senha" name="p" hint="Pelo menos 15 caracteres." error="A senha precisa ter pelo menos 15 caracteres." />);

    expect(screen.getByLabelText('Nova senha')).toHaveAccessibleDescription(
      'Pelo menos 15 caracteres. A senha precisa ter pelo menos 15 caracteres.',
    );
  });
});
