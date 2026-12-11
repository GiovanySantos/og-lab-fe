import { render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { describe, expect, it } from 'vitest';

import { TextField } from './TextField';

describe('TextField', () => {
  it('ties its visible label to the input', () => {
    render(<TextField label="E-mail" name="email" type="email" />);

    const input = screen.getByRole('textbox', { name: 'E-mail' });

    expect(input).toHaveAttribute('name', 'email');
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(input).not.toHaveAccessibleDescription();
  });

  it('marks the input invalid and describes it with the error text', () => {
    render(<TextField label="E-mail" name="email" error="Informe seu e-mail." />);

    const input = screen.getByRole('textbox', { name: 'E-mail' });

    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Informe seu e-mail.');
    // A filled field with no coloured border (2026-12-11): the error reads by its marked message.
    expect(input).toHaveClass('bg-off-white', 'border-transparent');
    expect(screen.getByText('Informe seu e-mail.')).toHaveClass('error-mark');
  });

  it('takes focus through its ref', () => {
    const ref = createRef<HTMLInputElement>();
    render(<TextField ref={ref} label="Senha" name="password" type="password" />);

    ref.current?.focus();

    expect(screen.getByLabelText('Senha')).toHaveFocus();
  });
});
